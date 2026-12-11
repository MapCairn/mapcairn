// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import {
  type Bounds,
  type LatLng,
  PortAbortError,
  SearchError,
  type SearchOptions,
  type SearchProvider,
  type SearchResult,
} from "@mapcairn/core";
import {
  defaultFetch,
  HTTP_UNAUTHORISED,
  isAbortError,
  throwIfAborted,
} from "../shared/fetch";
import { RequestSpacer } from "../shared/RequestSpacer";
import { bodyFailureMessage, readJsonWithin } from "../shared/readJson";

const DEFAULT_ENDPOINT = "https://nominatim.openstreetmap.org";
const DEFAULT_LIMIT = 6;

/** The raw item Nominatim returns, for both `search` and `reverse` in `jsonv2` format. */
interface NominatimItem {
  place_id?: number | string;
  name?: string;
  display_name?: string;
  lat?: string;
  lon?: string;
  /** `[south, north, west, east]`, as strings. */
  boundingbox?: readonly string[];
}

/** Options for {@link NominatimSearchProvider}. */
export interface NominatimSearchProviderOptions {
  /**
   * The `fetch` to use. Read lazily from `globalThis` when omitted, so a test
   * or a polyfill installed after construction is still honoured.
   */
  readonly fetch?: typeof fetch;
  /** The service address. Defaults to `https://nominatim.openstreetmap.org`. */
  readonly endpoint?: string;
  /**
   * Comma-separated ISO 3166-1 alpha-2 country codes. Biases ranking toward
   * those countries without excluding results elsewhere. Search only.
   */
  readonly countryCodes?: string;
  /** Results per search when the caller gives no limit. Defaults to 6. */
  readonly defaultLimit?: number;
  /**
   * Whether the browser believes it is online, used to tell "offline" from
   * "failed" after a network error. The host passes its device
   * preferences' `online` signal; defaults to always online.
   */
  readonly isOnline?: () => boolean;
  /**
   * The least time between the starts of two requests, searches and reverse
   * lookups alike. Defaults to 1000, Nominatim's published limit of one
   * request per second.
   */
  readonly minIntervalMs?: number;
  /**
   * The most bytes of an answer that are read before the request fails as
   * `"failed"`. Defaults to 256 KiB.
   */
  readonly maxResponseBytes?: number;
}

/** Nominatim's usage policy allows at most one request per second. */
const DEFAULT_MIN_INTERVAL_MS = 1000;

/**
 * 256 KiB. A search answers with a short list of places (six by default,
 * with no address details), so this is far past what the service means to
 * send.
 */
const DEFAULT_MAX_RESPONSE_BYTES = 256 * 1024;

function alwaysOnline(): boolean {
  return true;
}

function toBounds(
  boundingbox: NominatimItem["boundingbox"],
): Bounds | undefined {
  if (boundingbox?.length !== 4) {
    return undefined;
  }
  const [south, north, west, east] = boundingbox.map((part) =>
    Number.parseFloat(part),
  );
  if (
    south === undefined ||
    north === undefined ||
    west === undefined ||
    east === undefined ||
    [south, north, west, east].some(Number.isNaN)
  ) {
    return undefined;
  }
  return { south, west, north, east };
}

/**
 * Splits Nominatim's long `display_name` into a short label and the rest.
 * Places without a `name` (house numbers, for example) keep the whole string
 * as the label.
 */
function toLabels(item: NominatimItem): {
  label: string;
  secondaryLabel?: string;
} {
  const displayName = item.display_name ?? "";
  const name = item.name?.trim() ?? "";
  if (name === "") {
    return { label: displayName };
  }
  const prefix = `${name}, `;
  let rest = displayName;
  if (displayName.startsWith(prefix)) {
    rest = displayName.slice(prefix.length);
  } else if (displayName === name) {
    rest = "";
  }
  return rest === "" ? { label: name } : { label: name, secondaryLabel: rest };
}

function toSearchResult(item: NominatimItem): SearchResult | null {
  const lat = Number.parseFloat(item.lat ?? "");
  const lng = Number.parseFloat(item.lon ?? "");
  if (
    Number.isNaN(lat) ||
    Number.isNaN(lng) ||
    item.place_id === undefined ||
    item.display_name === undefined
  ) {
    return null;
  }
  const bounds = toBounds(item.boundingbox);
  return {
    id: String(item.place_id),
    ...toLabels(item),
    centre: { lat, lng },
    ...(bounds ? { bounds } : {}),
  };
}

/**
 * A {@link SearchProvider} backed by OpenStreetMap's Nominatim service.
 *
 * @remarks Privacy: every search sends the query text to the OpenStreetMap
 *   Nominatim service, and the browser sends the user's IP address, its user
 *   agent and the page's origin as the referrer with it, and no cookies. The
 *   usage policy asks for a valid Referer, so the policy is `strict-origin`:
 *   the origin and never the path, the query or the fragment, whatever the
 *   page's own referrer policy. A reverse lookup sends the position instead. Nothing is
 *   sent until the user submits a search or asks for a pin's address. The
 *   page's CSP must allow `connect-src https://nominatim.openstreetmap.org`.
 *
 *   Every request waits its turn in one queue per provider, so two starts
 *   are always at least `minIntervalMs` apart (one second by default), as
 *   the OpenStreetMap Foundation's Nominatim usage policy requires. A signal
 *   that fires while a request is queued abandons it without sending it.
 *
 *   Errors follow the port: a network failure is `SearchError("offline")`
 *   when `isOnline` says the device is offline and `"failed"` otherwise, HTTP 429 is
 *   `"rate-limited"`, any other non-OK response, or a body that is not what
 *   Nominatim documents or is larger than `maxResponseBytes`, is `"failed"`, and an aborted signal is a
 *   {@link PortAbortError}. A blank query resolves to no results without a
 *   request.
 */
export class NominatimSearchProvider implements SearchProvider {
  readonly #fetch: typeof fetch;
  readonly #endpoint: string;
  readonly #countryCodes: string | undefined;
  readonly #defaultLimit: number;
  readonly #isOnline: () => boolean;
  readonly #spacer: RequestSpacer;
  readonly #maxResponseBytes: number;

  constructor(options: NominatimSearchProviderOptions = {}) {
    this.#maxResponseBytes =
      options.maxResponseBytes ?? DEFAULT_MAX_RESPONSE_BYTES;
    this.#spacer = new RequestSpacer(
      options.minIntervalMs ?? DEFAULT_MIN_INTERVAL_MS,
    );
    this.#fetch = options.fetch ?? defaultFetch;
    this.#endpoint = (options.endpoint ?? DEFAULT_ENDPOINT).replace(/\/$/, "");
    this.#countryCodes = options.countryCodes;
    this.#defaultLimit = options.defaultLimit ?? DEFAULT_LIMIT;
    this.#isOnline = options.isOnline ?? alwaysOnline;
  }

  async search(
    query: string,
    options: SearchOptions = {},
  ): Promise<readonly SearchResult[]> {
    throwIfAborted(options.signal);
    const trimmed = query.trim();
    if (trimmed === "") {
      return [];
    }
    const params = new URLSearchParams({
      q: trimmed,
      format: "jsonv2",
      limit: String(options.limit ?? this.#defaultLimit),
      addressdetails: "0",
    });
    if (this.#countryCodes) {
      params.set("countrycodes", this.#countryCodes);
    }
    if (options.bias) {
      const { west, north, east, south } = options.bias;
      params.set("viewbox", `${west},${north},${east},${south}`);
    }
    const payload = await this.#get("search", params, options.signal);
    if (!Array.isArray(payload)) {
      throw new SearchError("failed");
    }
    return payload
      .map((item) => toSearchResult(item as NominatimItem))
      .filter((result): result is SearchResult => result !== null);
  }

  async reverse(
    position: LatLng,
    options: Pick<SearchOptions, "signal"> = {},
  ): Promise<SearchResult | null> {
    throwIfAborted(options.signal);
    const params = new URLSearchParams({
      format: "jsonv2",
      lat: String(position.lat),
      lon: String(position.lng),
    });
    const payload = await this.#get("reverse", params, options.signal);
    if (typeof payload !== "object" || payload === null || "error" in payload) {
      return null;
    }
    return toSearchResult(payload as NominatimItem);
  }

  /** Requests one Nominatim endpoint and returns the parsed JSON body. */
  async #get(
    path: "search" | "reverse",
    params: URLSearchParams,
    signal: AbortSignal | undefined,
  ): Promise<unknown> {
    await this.#spacer.wait(signal);
    // The signal may have fired between the turn and this line.
    throwIfAborted(signal);
    let response: Response;
    try {
      response = await this.#fetch(`${this.#endpoint}/${path}?${params}`, {
        signal,
        headers: { Accept: "application/json" },
        credentials: "omit",
        referrerPolicy: "strict-origin",
      });
    } catch (error) {
      if (signal?.aborted || isAbortError(error)) {
        throw new PortAbortError();
      }
      throw new SearchError(this.#isOnline() ? "failed" : "offline");
    }
    if (response.status === 429) {
      throw new SearchError("rate-limited");
    }
    if (response.status === HTTP_UNAUTHORISED) {
      throw new SearchError("unauthorised");
    }
    if (!response.ok) {
      throw new SearchError(
        "failed",
        `Search failed: HTTP ${response.status}.`,
      );
    }
    try {
      return await readJsonWithin(response, this.#maxResponseBytes);
    } catch (error) {
      if (signal?.aborted) {
        throw new PortAbortError();
      }
      throw new SearchError("failed", bodyFailureMessage(error));
    }
  }
}
