// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { PortAbortError } from "@mapcairn/core";

/**
 * Calls the `fetch` on `globalThis` at the moment of the request, not the one
 * there when the adapter was built, so a test or a polyfill installed later is
 * still used. The default for every adapter that takes an optional `fetch`.
 */
export function defaultFetch(
  ...args: Parameters<typeof fetch>
): ReturnType<typeof fetch> {
  return globalThis.fetch(...args);
}

/**
 * Whether `error` is the `AbortError` a cancelled `fetch` rejects with. Only
 * an `Error` (a `DOMException` included) counts, so a plain object that only
 * carries the name does not.
 */
export function isAbortError(error: unknown): boolean {
  return error instanceof Error && error.name === "AbortError";
}

/**
 * The HTTP status a service answers when a request carries no valid
 * credentials. The adapters read it as the port's `unauthorised` kind. A 403
 * is left to each adapter's other rules, because a public provider sends it to
 * a client it has blocked, which signing in would not fix.
 */
export const HTTP_UNAUTHORISED = 401;

/** Throws a {@link PortAbortError} when the caller's signal has already fired. */
export function throwIfAborted(signal: AbortSignal | undefined): void {
  if (signal?.aborted) {
    throw new PortAbortError();
  }
}
