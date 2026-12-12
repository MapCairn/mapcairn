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
  type LayerSource,
  loadsFeatures,
  maxAgeFromCacheControl,
  type RequestHook,
  RequestHookError,
  SharedResponseCache,
} from "@mapcairn/core";
import { defaultFetch } from "../shared/fetch";
import { ResponseBodyError, readJsonWithin } from "../shared/readJson";
import { withRequestHook } from "../shared/requestHook";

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

/**
 * The message for a request that did not get an answer. A failed request hook
 * gets its own fixed text: nothing the hook returned or threw may reach it.
 */
function failureMessage(error: unknown): string {
  return error instanceof RequestHookError
    ? error.message
    : `The request failed: ${String(error)}`;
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
 *   `requestInit` hook sets a credentials mode. A feed, query or detail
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

  async load(request: LayerLoadRequest): Promise<readonly LayerFeature[]> {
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
    return decodeFeeds(definition, raws, this.#decoders);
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

  async identify(
    request: LayerIdentifyRequest,
  ): Promise<readonly LayerFeature[]> {
    const { definition, controls, now, at, signal } = request;
    const { value } = await this.#fetchJson(
      identifyRequestUrl(definition, controls, now, at),
      signal,
      MAX_IDENTIFY_RESPONSE_BYTES,
    );
    return decodeIdentify(definition, value, this.#decoders, at);
  }

  /**
   * A feed or detail answer, kept and shared as the cache decides. A `fresh`
   * answer first forgets what is kept for the URL, and any request in flight
   * for it, and asks the browser to revalidate its own copy.
   */
  #get(
    url: string,
    signal: AbortSignal | undefined,
    { minimumSeconds = 0, fresh = false }: GetOptions = {},
  ): Promise<unknown> {
    if (fresh) {
      this.#cache.discard(url);
    }
    return this.#cache.load(
      url,
      async (requestSignal) => {
        const { value, cacheControl } = await this.#fetchJson(
          url,
          requestSignal,
          this.#maxResponseBytes,
          fresh ? "no-cache" : undefined,
        );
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
    cache?: RequestCache,
  ): Promise<FetchedJson> {
    if (signal?.aborted) {
      throw new LayerError("aborted");
    }
    let response: Response;
    try {
      response = await this.#fetch(
        url,
        await withRequestHook(this.#requestInit, url, {
          ...(signal ? { signal } : {}),
          credentials: "omit",
          referrerPolicy: "no-referrer",
          mode: "cors",
          ...(cache ? { cache } : {}),
        }),
      );
    } catch (error) {
      throw signal?.aborted
        ? new LayerError("aborted")
        : new LayerError("network", failureMessage(error));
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
