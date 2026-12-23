// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import {
  createDecoderRegistry,
  type DecoderRegistry,
  decodeDetail,
  decodeFeeds,
  decodeIdentify,
  detailUrl,
  failureKindForStatus,
  feedUrls,
  identifyRequestUrl,
  type LayerDetailRequest,
  LayerError,
  type LayerFeature,
  type LayerIdentifyRequest,
  type LayerLoadRequest,
  type LayerLoadResult,
  type LayerSource,
  loadsFeatures,
  maxAgeFromCacheControl,
  type RequestHook,
  type RequestHookInit,
  resolveRequestHook,
  SharedResponseCache,
} from "@mapcairn/core";
import { defaultFetch } from "../shared/fetch";
import { ResponseBodyError, readJsonWithin } from "../shared/readJson";
import { applyRequestHookInit } from "../shared/requestHook";

/**
 * The most bytes of an identify answer that are read: 1 MiB. A service
 * answers a tap with a handful of features, and this source decodes at most
 * `MAX_IDENTIFIED_FEATURES` of them, so an answer past this is not one a
 * layer meant to send and is refused as `invalid` without being held in
 * memory whole.
 */
export const MAX_IDENTIFY_RESPONSE_BYTES = 1024 * 1024;

/**
 * The most bytes of a feed, query or detail answer a source reads unless its
 * options say otherwise: 4 MiB. The largest answer the reference site's
 * definitions document is the country outlines, about 840 KB decoded, so this
 * is about five times that. An answer past the limit is refused as `invalid`
 * without being held in memory whole.
 */
export const DEFAULT_MAX_RESPONSE_BYTES = 4 * 1024 * 1024;

/** What no hook adds. Used without waiting, so a request with no hook starts as it always did. */
const NO_HOOK_INIT: RequestHookInit = {};

/** Whether the host's hook gave this request headers or a credentials mode. */
function isAuthorised({ headers, credentials }: RequestHookInit): boolean {
  return headers !== undefined || credentials !== undefined;
}

/**
 * The browser cache mode for a request. An authorised answer is never stored
 * by the browser's own HTTP cache (`no-store`), so a later person is not
 * served it; any other request keeps `otherwise`.
 */
function cacheModeFor(
  hookInit: RequestHookInit,
  otherwise: RequestCache | undefined,
): RequestCache | undefined {
  return isAuthorised(hookInit) ? "no-store" : otherwise;
}

/** A parsed answer, with the `Cache-Control` it came with. */
interface FetchedJson {
  readonly value: unknown;
  readonly cacheControl: string | null;
}

/** How one feed or detail answer is asked for. */
interface GetOptions {
  /** A floor under the provider's `max-age`, in seconds. */
  readonly minimumSeconds?: number;
  /** Skips what is kept and what is in flight for the URL. */
  readonly fresh?: boolean;
}

/** Options for {@link FetchLayerSource}. */
export interface FetchLayerSourceOptions {
  /**
   * The `fetch` to use. Read lazily from `globalThis` when omitted, so a test
   * can replace it after construction.
   */
  readonly fetch?: typeof fetch;
  /**
   * The host's request hook: headers and a credentials mode for each request,
   * for a service that sits behind a login. See {@link RequestHook}.
   */
  readonly requestInit?: RequestHook;
  /** Decoders by name. Defaults to the built-ins (`geojson`). */
  readonly decoders?: DecoderRegistry;
  /** The clock for the response cache. Defaults to `Date.now`. */
  readonly now?: () => number;
  /**
   * The most bytes of a feed, query or detail answer to read, for every layer
   * this source serves. Defaults to {@link DEFAULT_MAX_RESPONSE_BYTES}. A host
   * with one layer that is larger by design raises it for all of them.
   */
  readonly maxResponseBytes?: number;
}

/**
 * The {@link LayerSource} for every layer: it fills the definition's URL
 * template, fetches it, and decodes it with the decoder the definition names.
 * Nothing here knows a provider.
 *
 * @remarks Requests send no cookies and no referrer, unless the host's
 *   `requestInit` hook sets a credentials mode. An answer asked for with headers
 *   or a credentials mode from that hook is never kept or shared by this
 *   source, and is fetched with the `no-store` cache mode so the browser's HTTP
 *   cache does not keep it either; one the hook gave nothing for is cached as
 *   below. The host's own server should send `Cache-Control: private, no-store`
 *   (or `Vary: Authorization`) on authorised answers, because the engine's tile
 *   requests go through the browser cache. A feed, query or detail
 *   answer is read at most `maxResponseBytes` (default
 *   {@link DEFAULT_MAX_RESPONSE_BYTES}), the same for every layer, and a larger
 *   one is refused as `invalid`. Feed responses are kept
 *   in a {@link SharedResponseCache} for their `Cache-Control` `max-age`, and
 *   a request in flight is shared, so several layers split from one feed cost
 *   one request. A load with `fresh` (a refresh of the layer) forgets what is
 *   kept for its URLs and any request in flight for them, and asks the
 *   browser to revalidate. A detail URL comes from the provider's data, so it is
 *   requested only when it is `https` on an origin the definition declares.
 *
 *   `identify` never uses that cache: a tap's URL is different every time, so
 *   a kept answer is never read again and would push feed responses out,
 *   and the answer is not shared with another request in flight. It ignores
 *   `Cache-Control`, and reads at most {@link MAX_IDENTIFY_RESPONSE_BYTES}.
 *   A 401 or 403 is `unauthorised`.
 */
export class FetchLayerSource implements LayerSource {
  readonly #fetch: typeof fetch;
  readonly #requestInit: RequestHook | undefined;
  readonly #decoders: DecoderRegistry;
  readonly #cache: SharedResponseCache<unknown>;
  readonly #maxResponseBytes: number;

  constructor(options: FetchLayerSourceOptions = {}) {
    this.#fetch = options.fetch ?? defaultFetch;
    this.#requestInit = options.requestInit;
    this.#decoders = options.decoders ?? createDecoderRegistry();
    this.#cache = new SharedResponseCache({ now: options.now ?? Date.now });
    this.#maxResponseBytes =
      options.maxResponseBytes ?? DEFAULT_MAX_RESPONSE_BYTES;
  }

  /** Loads the features of a feed or query layer, from the answer that is kept when it is still fresh. */
  async load(request: LayerLoadRequest): Promise<LayerLoadResult> {
    const { definition, controls, now, signal, area, fresh } = request;
    const cacheSeconds =
      loadsFeatures(definition) && definition.source.kind === "feed"
        ? (definition.source.cacheSeconds ?? 0)
        : 0;
    const raws = await this.#getAll(
      feedUrls(definition, controls, now, area),
      signal,
      { minimumSeconds: cacheSeconds, fresh: fresh === true },
    );
    return { features: decodeFeeds(definition, raws, this.#decoders) };
  }

  /**
   * Every URL's answer, asked at once. When one fails the rest are stopped
   * and the whole fails, so a layer never shows half of what it asked for.
   * The caller's `signal` stops them all.
   */
  async #getAll(
    urls: readonly string[],
    signal: AbortSignal | undefined,
    how: GetOptions,
  ): Promise<unknown[]> {
    const group = new AbortController();
    const stop = () => group.abort();
    if (signal?.aborted) {
      stop();
    }
    signal?.addEventListener("abort", stop, { once: true });
    try {
      return await Promise.all(
        urls.map((url) =>
          this.#get(url, group.signal, how).catch((error) => {
            stop();
            throw error;
          }),
        ),
      );
    } finally {
      signal?.removeEventListener("abort", stop);
    }
  }

  /** Loads a feature's detail, only from an `https` address on an origin the definition declares. */
  async loadDetail(
    request: LayerDetailRequest,
  ): Promise<readonly LayerFeature[]> {
    const url = detailUrl(request.definition, request.feature);
    if (url === null) {
      throw new LayerError("invalid", "The detail URL is not allowed.");
    }
    const raw = await this.#get(url, request.signal);
    return decodeDetail(request.definition, raw, this.#decoders);
  }

  /** Asks a raster layer what is at a place. The answer is never kept. */
  async identify(
    request: LayerIdentifyRequest,
  ): Promise<readonly LayerFeature[]> {
    const { definition, controls, now, at, signal } = request;
    const url = identifyRequestUrl(definition, controls, now, at);
    const hookInit = this.#requestInit
      ? await this.#hookInit(url)
      : NO_HOOK_INIT;
    const { value } = await this.#fetchJson(
      url,
      signal,
      MAX_IDENTIFY_RESPONSE_BYTES,
      hookInit,
      cacheModeFor(hookInit, undefined),
    );
    return decodeIdentify(definition, value, this.#decoders, at);
  }

  /**
   * A feed or detail answer, kept and shared as the cache decides. A `fresh`
   * answer first forgets what is kept for the URL, and any request in flight
   * for it, and asks the browser to revalidate its own copy.
   */
  async #get(
    url: string,
    signal: AbortSignal | undefined,
    { minimumSeconds = 0, fresh = false }: GetOptions = {},
  ): Promise<unknown> {
    if (fresh) {
      this.#cache.discard(url);
    }
    const hookInit = this.#requestInit
      ? await this.#hookInit(url)
      : NO_HOOK_INIT;
    const fetchAnswer = (requestSignal: AbortSignal | undefined) =>
      this.#fetchJson(
        url,
        requestSignal,
        this.#maxResponseBytes,
        hookInit,
        cacheModeFor(hookInit, fresh ? "no-cache" : undefined),
      );
    if (isAuthorised(hookInit)) {
      // An answer asked for with a person's credentials is theirs: it is
      // neither kept for the next person nor shared with another request.
      return (await fetchAnswer(signal)).value;
    }
    return this.#cache.load(
      url,
      async (requestSignal) => {
        const { value, cacheControl } = await fetchAnswer(requestSignal);
        return {
          value,
          maxAgeSeconds: Math.max(
            minimumSeconds,
            maxAgeFromCacheControl(cacheControl),
          ),
        };
      },
      signal,
    );
  }

  /**
   * What the host's request hook adds for `url`.
   *
   * @throws `LayerError` `network`, with a fixed message, when the hook fails
   *   or gives anything malformed.
   */
  #hookInit(url: string): Promise<RequestHookInit> {
    return resolveRequestHook(this.#requestInit, url).catch((error: Error) => {
      throw new LayerError("network", error.message);
    });
  }

  /**
   * Asks for `url` and parses the answer as JSON, with no cookies, no
   * referrer and no storage: the one fetch every request goes through.
   *
   * @throws `LayerError` `aborted` when `signal` fires, before or during the
   *   request or while the body is read; `network` when no answer came; the
   *   kind `failureKindForStatus` gives, with the status, when the status is
   *   not 2xx; `invalid` when the body is over `maxBytes` or is not JSON.
   */
  async #fetchJson(
    url: string,
    signal: AbortSignal | undefined,
    maxBytes: number,
    hookInit: RequestHookInit,
    cache?: RequestCache,
  ): Promise<FetchedJson> {
    if (signal?.aborted) {
      throw new LayerError("aborted");
    }
    let response: Response;
    try {
      response = await this.#fetch(
        url,
        applyRequestHookInit(
          {
            ...(signal ? { signal } : {}),
            credentials: "omit",
            referrerPolicy: "no-referrer",
            mode: "cors",
            ...(cache ? { cache } : {}),
          },
          hookInit,
        ),
      );
    } catch {
      throw signal?.aborted
        ? new LayerError("aborted")
        : new LayerError("network", "The request failed.");
    }
    if (!response.ok) {
      throw new LayerError(
        failureKindForStatus(response.status),
        `The provider answered ${response.status}.`,
        { status: response.status },
      );
    }
    try {
      return {
        value: await readJsonWithin(response, maxBytes),
        cacheControl: response.headers.get("cache-control"),
      };
    } catch (error) {
      if (signal?.aborted) {
        throw new LayerError("aborted");
      }
      throw error instanceof ResponseBodyError
        ? new LayerError("invalid", error.message)
        : error;
    }
  }
}
