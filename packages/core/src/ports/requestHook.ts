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
