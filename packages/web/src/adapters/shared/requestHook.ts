// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { type RequestHook, resolveRequestHook } from "@mapcairn/core";

/**
 * The `fetch` init for `url` with what the host's {@link RequestHook} adds:
 * its headers (which replace a header of the same name, in any case) and its
 * credentials mode. Everything else in `base` stays. Without a hook, or with
 * nothing from it, `base` is returned as it is.
 *
 * @throws `RequestHookError` when the hook throws or rejects; the caller maps
 *   it as it maps a `fetch` that fails.
 */
export async function withRequestHook(
  hook: RequestHook | undefined,
  url: string,
  base: RequestInit,
): Promise<RequestInit> {
  const { headers, credentials } = await resolveRequestHook(hook, url);
  if (headers === undefined && credentials === undefined) {
    return base;
  }
  const merged = new Headers(base.headers);
  for (const [name, value] of Object.entries(headers ?? {})) {
    merged.set(name, value);
  }
  return {
    ...base,
    ...(headers ? { headers: merged } : {}),
    ...(credentials ? { credentials } : {}),
  };
}
