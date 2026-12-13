// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
/**
 * What every port error class takes as its last argument: the cause, as for
 * any `Error`. The classes for a request add the HTTP status
 * ({@link ServiceErrorOptions}).
 */
export interface PortErrorOptions {
  /** What caused the error, as for any `Error`. */
  readonly cause?: unknown;
}

/**
 * The options `Error` takes for these, with no `cause` property at all when
 * none was given, so `"cause" in error` stays false.
 *
 * @internal
 */
export function errorOptions(
  options: PortErrorOptions | undefined,
): ErrorOptions | undefined {
  return options?.cause === undefined ? undefined : { cause: options.cause };
}

/**
 * Thrown by an async port when the caller's `AbortSignal` fires before the
 * work finishes. Callers treat it as "ignore this result", never as a failure
 * to show the user.
 */
export class PortAbortError extends Error {
  /** Always `aborted`, so a `catch` can read `kind` on every port error. */
  readonly kind = "aborted";

  constructor(options?: PortErrorOptions) {
    super("The operation was cancelled.", errorOptions(options));
    this.name = "PortAbortError";
  }
}

/**
 * What went wrong with a request, the same for every port: no answer came
 * (`network`: a refused connection, CORS, or a device that is offline), the
 * service refused the caller's credentials (`unauthorised`, from 401 or 403),
 * it refused for now (`rate-limited`, from 429), it failed itself (`server`,
 * from 5xx), or the request or the answer did not fit (`invalid`: any other
 * status, or an answer that could not be read).
 *
 * More kinds may be added in a minor release, so a reader treats a kind it
 * does not know as `invalid`.
 */
export type RequestFailureKind =
  | "network"
  | "unauthorised"
  | "rate-limited"
  | "server"
  | "invalid";

/**
 * What a {@link ServiceError} may carry besides its kind and message.
 */
export interface ServiceErrorOptions extends PortErrorOptions {
  /** The HTTP status, when an answer came. Never a URL or a header. */
  readonly status?: number;
}

/**
 * The base of every port error that a request can cause: a
 * `SearchError`, `LayerError`, `RoutingError` or `FeatureQueryError`. A reader
 * that handles a `ServiceError` handles them all. Its subclasses are public,
 * and a provider may throw a `ServiceError` itself.
 */
export class ServiceError<K extends string = string> extends Error {
  /** What went wrong. Each port names its own kinds. */
  readonly kind: K;
  /** The HTTP status, when an answer came. */
  readonly status?: number;

  constructor(kind: K, message: string, options: ServiceErrorOptions = {}) {
    super(message, errorOptions(options));
    this.name = "ServiceError";
    this.kind = kind;
    if (options.status !== undefined) {
      this.status = options.status;
    }
  }
}

/** Every request failure kind, kept complete by the type checker. */
const REQUEST_FAILURE_RECORD: Readonly<Record<RequestFailureKind, true>> = {
  network: true,
  unauthorised: true,
  "rate-limited": true,
  server: true,
  invalid: true,
};

/**
 * The request failure kinds this release knows, for a reader that must tell
 * them from a port's own kinds or from a kind a later release adds.
 *
 * @internal
 */
export const REQUEST_FAILURE_KINDS: ReadonlySet<RequestFailureKind> = new Set(
  Object.keys(REQUEST_FAILURE_RECORD) as RequestFailureKind[],
);

/**
 * Whether a kind is one of the {@link REQUEST_FAILURE_KINDS} this release knows.
 *
 * @internal
 */
export function isRequestFailureKind(kind: string): kind is RequestFailureKind {
  return (REQUEST_FAILURE_KINDS as ReadonlySet<string>).has(kind);
}

/** No HTTP answer at all, as `fetch` reports a response it could not read. */
const NO_STATUS = 0;
const SUCCESS_MIN = 200;
const SUCCESS_MAX = 299;
const HTTP_UNAUTHORISED = 401;
const HTTP_FORBIDDEN = 403;
const HTTP_TOO_MANY_REQUESTS = 429;
const SERVER_MIN = 500;
const SERVER_MAX = 599;

/**
 * The kind for an HTTP status that is not a success: 401 and 403 are
 * `unauthorised`, 429 `rate-limited`, 5xx `server`, and every other status
 * `invalid`, including 400, 404, 1xx and a 3xx that reached the caller.
 * Status 0, which `fetch` gives an opaque or failed response, is `network`:
 * no answer was read.
 *
 * @throws RangeError for a 2xx status, which is not a failure.
 */
export function failureKindForStatus(status: number): RequestFailureKind {
  if (status === NO_STATUS) {
    return "network";
  }
  if (status >= SUCCESS_MIN && status <= SUCCESS_MAX) {
    throw new RangeError(`${status} is a success, not a failure.`);
  }
  if (status === HTTP_UNAUTHORISED || status === HTTP_FORBIDDEN) {
    return "unauthorised";
  }
  if (status === HTTP_TOO_MANY_REQUESTS) {
    return "rate-limited";
  }
  if (status >= SERVER_MIN && status <= SERVER_MAX) {
    return "server";
  }
  return "invalid";
}

/**
 * Why a place search failed: one of the {@link RequestFailureKind}s. A
 * cancelled search rejects with {@link PortAbortError}, not with a kind.
 * Whether the device is offline is the interface's to read, from
 * `DevicePreferences`, not the provider's to say.
 *
 * More kinds may be added in a minor release, so a reader treats a kind it
 * does not know as `invalid`.
 */
export type SearchErrorKind = RequestFailureKind;

/** The only error a search provider throws, apart from {@link PortAbortError}. */
export class SearchError extends ServiceError<SearchErrorKind> {
  constructor(
    kind: SearchErrorKind,
    message?: string,
    options?: ServiceErrorOptions,
  ) {
    super(kind, message ?? `Search failed: ${kind}.`, options);
    this.name = "SearchError";
  }
}

/**
 * Why finding the user's location failed.
 *
 * More kinds may be added in a minor release, so a reader treats a kind it
 * does not know as `unavailable`.
 */
export type LocationErrorKind = "denied" | "unavailable" | "timeout";

/** The only error a location provider throws, apart from {@link PortAbortError}. */
export class LocationError extends Error {
  /** Why no fix was found: `denied`, `unavailable` or `timeout`. */
  readonly kind: LocationErrorKind;

  constructor(
    kind: LocationErrorKind,
    message?: string,
    options?: PortErrorOptions,
  ) {
    super(message ?? `Location failed: ${kind}.`, errorOptions(options));
    this.name = "LocationError";
    this.kind = kind;
  }
}

/**
 * Why a layer could not load: one of the {@link RequestFailureKind}s, where
 * `invalid` also covers a response that could not be decoded; or it held no
 * features (`empty`, which only `load` and `loadDetail` use: `identify`
 * resolves to an empty list), or the caller cancelled it (`aborted`, which
 * callers ignore).
 *
 * More kinds may be added in a minor release, so a reader treats a kind it
 * does not know as `invalid`.
 */
export type LayerErrorKind = RequestFailureKind | "empty" | "aborted";

/** The only error a layer source rejects with. */
export class LayerError extends ServiceError<LayerErrorKind> {
  constructor(
    kind: LayerErrorKind,
    message?: string,
    options?: ServiceErrorOptions,
  ) {
    super(kind, message ?? `The layer could not load: ${kind}.`, options);
    this.name = "LayerError";
  }
}

/**
 * Why a route or a travel-time area could not be found: one of the
 * {@link RequestFailureKind}s; or no route links the stops (`no-route`), the
 * provider does not offer what was asked, such as a travel mode
 * (`unsupported`), or the caller cancelled it (`aborted`, which callers
 * ignore).
 *
 * More kinds may be added in a minor release, so a reader treats a kind it
 * does not know as `network`.
 */
export type RoutingErrorKind =
  | RequestFailureKind
  | "no-route"
  | "unsupported"
  | "aborted";

/** The only error a routing provider rejects with. */
export class RoutingError extends ServiceError<RoutingErrorKind> {
  constructor(
    kind: RoutingErrorKind,
    message?: string,
    options?: ServiceErrorOptions,
  ) {
    super(kind, message ?? `Routing failed: ${kind}.`, options);
    this.name = "RoutingError";
  }
}

/**
 * Why a query for the features inside an area failed: one of the
 * {@link RequestFailureKind}s; or the host cannot answer for the layers or
 * the area asked about (`unsupported`), or the caller cancelled it
 * (`aborted`, which callers ignore).
 *
 * More kinds may be added in a minor release, so a reader treats a kind it
 * does not know as `invalid`.
 *
 * Beta with {@link FeatureQuery}.
 *
 * @beta
 */
export type FeatureQueryErrorKind =
  | RequestFailureKind
  | "unsupported"
  | "aborted";

/**
 * The only error a feature query rejects with. Beta with {@link FeatureQuery}.
 *
 * @beta
 */
export class FeatureQueryError extends ServiceError<FeatureQueryErrorKind> {
  constructor(
    kind: FeatureQueryErrorKind,
    message?: string,
    options?: ServiceErrorOptions,
  ) {
    super(kind, message ?? `The feature query failed: ${kind}.`, options);
    this.name = "FeatureQueryError";
  }
}

/**
 * Why a map failed: its engine could not start without WebGL, the engine or
 * its basemap could not load (`load-failed`), the engine `stopped` working
 * after it had loaded, or `toImage` could not produce an image
 * (`export-failed`). `interface-load-failed` is not the engine's or the
 * basemap's failure: part of the interface that is fetched apart did not
 * load, so no map is shown. It is not in `0.2.0` or any earlier release.
 *
 * More reasons may be added in a minor release, so a reader treats one it
 * does not know as `load-failed`.
 */
export type MapEngineErrorReason =
  | "webgl-unavailable"
  | "load-failed"
  | "interface-load-failed"
  | "stopped"
  | "export-failed";

/**
 * What a {@link MapEngineError} says in its `kind`: a {@link MapEngineErrorReason},
 * or, on a `MapImageExportError`, one of its own
 * {@link MapImageExportErrorKind}s. A host narrows on `kind` and treats a value
 * it does not know as `load-failed`.
 */
export type MapEngineErrorKind = MapEngineErrorReason | MapImageExportErrorKind;

/**
 * The only error a map adapter rejects with when its engine cannot start, and
 * the payload of its `fatalError` event when the engine stops later.
 */
export class MapEngineError extends Error {
  /**
   * What went wrong, as every other port error says it: a
   * {@link MapEngineErrorReason}, or on a `MapImageExportError` the image
   * kind.
   */
  readonly kind: MapEngineErrorKind;

  constructor(
    kind: MapEngineErrorReason,
    message?: string,
    options?: PortErrorOptions,
  ) {
    super(
      message ?? `The map engine could not start: ${kind}.`,
      errorOptions(options),
    );
    this.name = "MapEngineError";
    this.kind = kind;
  }
}

/**
 * Why a requested image was not made: the request was not valid (`invalid`),
 * the image would be larger than the size limits allow, or the device could
 * not draw it that large (`too-large`), or the tiles the view needs had not
 * finished loading in time (`timed-out`).
 *
 * More kinds may be added in a minor release, so a reader treats a kind it
 * does not know as an image that could not be made.
 */
export type MapImageExportErrorKind = "invalid" | "too-large" | "timed-out";

/**
 * What `toImage` rejects with when a requested size or view cannot be
 * honoured. It is a {@link MapEngineError}, so a caller that only handles
 * that still works, and `kind` says which of the three it was.
 */
export class MapImageExportError extends MapEngineError {
  /** Why the image was refused or not drawn: `invalid`, `too-large` or `timed-out`. */
  override readonly kind: MapImageExportErrorKind;

  constructor(
    kind: MapImageExportErrorKind,
    message: string,
    options?: PortErrorOptions,
  ) {
    super("export-failed", message, options);
    this.name = "MapImageExportError";
    this.kind = kind;
  }
}

/**
 * Why no file was opened: the person closed the picker or the caller
 * cancelled (`cancelled`, which callers ignore), the file was larger than
 * allowed (`too-large`), it could not be read (`unreadable`), or the browser
 * cannot open files (`unsupported`).
 *
 * More kinds may be added in a minor release, so a reader treats a kind it
 * does not know as `unreadable`.
 */
export type FileOpenErrorKind =
  | "cancelled"
  | "too-large"
  | "unreadable"
  | "unsupported";

/** The only error a file opener rejects with. */
export class FileOpenError extends Error {
  /** Why no file was read: `cancelled`, `too-large`, `unreadable` or `unsupported`. */
  readonly kind: FileOpenErrorKind;

  constructor(
    kind: FileOpenErrorKind,
    message?: string,
    options?: PortErrorOptions,
  ) {
    super(
      message ?? `The file could not be opened: ${kind}.`,
      errorOptions(options),
    );
    this.name = "FileOpenError";
    this.kind = kind;
  }
}
