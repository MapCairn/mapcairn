// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors

/** The request a {@link RequestHook} is asked about. */
export interface RequestHookRequest {
  /** The URL about to be requested, so the hook can answer for its own origins only. */
  readonly url: string;
}

/**
 * What a {@link RequestHook} adds to a request: headers and a credentials
 * mode, and nothing else. The method, body, signal and referrer policy stay
 * the SDK's.
 */
export interface RequestHookInit {
  /** Headers to send. They replace a header of the same name the SDK sets. */
  readonly headers?: Readonly<Record<string, string>>;
  /**
   * The `fetch` credentials mode. The SDK's fetch adapters send `omit` when the
   * hook sets none; the map adapter leaves the engine's default, which sends
   * cookies to the same origin only.
   */
  readonly credentials?: "omit" | "same-origin" | "include";
}

/**
 * The optional `requestInit` member of the options of every adapter that makes
 * a request. It lets a host that sits behind a login attach credentials: the
 * SDK never shows a login screen and never stores what the hook returns. It
 * is called for each request, so a token can be refreshed between calls.
 * It must settle quickly: a request waits for it, and the caller's abort
 * signal does not cut that wait short. It is given the whole URL, search text
 * and positions included, so a host must not log it.
 *
 * @remarks Nothing the hook returns reaches a URL, a shared link, storage or
 *   an error report. A hook that throws or rejects, or returns anything
 *   malformed, fails the request as `network`, with a fixed message. An adapter
 *   a host writes applies the hook with `resolveRequestHook`.
 */
export type RequestHook = (
  request: RequestHookRequest,
) => RequestHookInit | undefined | Promise<RequestHookInit | undefined>;

/**
 * Thrown in place of whatever a {@link RequestHook} threw. It has a fixed
 * message and no cause, so a token in the hook's own error never reaches an
 * error report.
 *
 * @internal
 */
export class RequestHookError extends Error {
  constructor() {
    super("The request hook failed.");
    this.name = "RequestHookError";
  }
}

const CREDENTIALS_MODES: ReadonlySet<string> = new Set([
  "omit",
  "same-origin",
  "include",
]);

/** A header name as HTTP writes it: one or more token characters. */
const HEADER_NAME = /^[!#$%&'*+\-.^_`|~0-9A-Za-z]+$/;

/** A header value `fetch` accepts: Latin-1, with no control character but a tab. */
const HEADER_VALUE = /^[\t\u0020-\u007e\u0080-\u00ff]*$/;

/**
 * A fresh record of the header entries of `headers`, with lower-cased names,
 * or `undefined` when `headers` is not a plain record of valid names and
 * string values. Each own enumerable entry is read once, so a getter cannot
 * pass the check and then answer something else, and nothing of the host's
 * object is touched again. A `Headers` instance is refused.
 */
function copyHeaders(headers: unknown): Record<string, string> | undefined {
  if (typeof headers !== "object" || headers === null) {
    return undefined;
  }
  const prototype = Object.getPrototypeOf(headers);
  if (prototype !== Object.prototype && prototype !== null) {
    return undefined;
  }
  const source = headers as Record<string, unknown>;
  const copy: Record<string, string> = Object.create(null);
  for (const name of Object.keys(source)) {
    const value = source[name];
    if (
      !HEADER_NAME.test(name) ||
      typeof value !== "string" ||
      !HEADER_VALUE.test(value)
    ) {
      return undefined;
    }
    copy[name.toLowerCase()] = value;
  }
  return copy;
}

/**
 * The headers and credentials mode of a hook's result, read once each into a
 * fresh object. Throws when the result, its headers or its credentials mode
 * are malformed.
 */
function copyResult(result: unknown): RequestHookInit {
  if (result === undefined || result === null) {
    return {};
  }
  if (typeof result !== "object") {
    throw new RequestHookError();
  }
  const { headers, credentials } = result as Record<string, unknown>;
  const copy =
    headers === undefined ? undefined : (copyHeaders(headers) ?? null);
  const knownCredentials =
    credentials === undefined ||
    (typeof credentials === "string" && CREDENTIALS_MODES.has(credentials));
  if (copy === null || !knownCredentials) {
    throw new RequestHookError();
  }
  return {
    ...(copy ? { headers: copy } : {}),
    ...(credentials === undefined
      ? {}
      : { credentials: credentials as RequestHookInit["credentials"] }),
  };
}

/**
 * Calls `hook` for `url` and returns only the headers and credentials mode it
 * gave, copied into a new object (header names in lower case), so an adapter
 * applies exactly what the contract allows and never reads the host's own
 * object again.
 *
 * @throws An `Error` with the fixed message `The request hook failed.` for
 *   anything that goes wrong, whatever its cause: the hook throws or rejects,
 *   its result is odd (a throwing getter or a hostile proxy), or its headers
 *   are not a plain record of valid names and values. The error has no cause,
 *   so an adapter answers as `network` with the message and nothing else.
 *
 * @remarks An adapter that makes its own requests, such as a copy of the
 *   reference host's layer source, calls this for each request and puts the
 *   result in the `fetch` init, so it applies the hook as the SDK's adapters
 *   do. The header names come back in lower case, so merge them with the
 *   adapter's own headers without regard to case, as `Headers.set` does; the
 *   credentials mode is only what the hook gave, and an adapter that sends
 *   cookies to no one by default (`omit`) keeps that when it is absent. The
 *   `@mapcairn/sdk/browser` bundle carries its own copy of this code and does
 *   not export it.
 */
export async function resolveRequestHook(
  hook: RequestHook | undefined,
  url: string,
): Promise<RequestHookInit> {
  if (hook === undefined) {
    return {};
  }
  try {
    return copyResult(await hook({ url }));
  } catch {
    throw new RequestHookError();
  }
}
