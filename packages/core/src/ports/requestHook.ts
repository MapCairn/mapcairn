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
  /** The `fetch` credentials mode. The SDK sends `omit` when the hook does not set one. */
  readonly credentials?: "omit" | "same-origin" | "include";
}

/**
 * The optional `requestInit` member of the options of every adapter that makes
 * a request. It lets a host that sits behind a login attach credentials: the
 * SDK never shows a login screen and never stores what the hook returns. It
 * is called for each request, so a token can be refreshed between calls.
 *
 * @remarks Nothing the hook returns reaches a URL, a shared link, storage or
 *   an error report. A hook that throws or rejects fails the request as
 *   `network`, with a fixed message.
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

/**
 * Calls `hook` for `url` and returns only the headers and credentials mode it
 * gave, so an adapter applies exactly what the contract allows.
 *
 * @throws {@link RequestHookError} when the hook throws or rejects.
 * @internal
 */
export async function resolveRequestHook(
  hook: RequestHook | undefined,
  url: string,
): Promise<RequestHookInit> {
  if (hook === undefined) {
    return {};
  }
  let result: RequestHookInit | undefined;
  try {
    result = await hook({ url });
  } catch {
    throw new RequestHookError();
  }
  const { headers, credentials } = result ?? {};
  return {
    ...(headers ? { headers } : {}),
    ...(credentials !== undefined && CREDENTIALS_MODES.has(credentials)
      ? { credentials }
      : {}),
  };
}
