// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import {
  type RequestHook,
  type RequestHookInit,
  resolveRequestHook,
} from "@mapcairn/core";

/**
 * The `fetch` init with what a host's request hook gave: its headers (which
 * replace a header of the same name, in any case) and its credentials mode.
 * Everything else in `base` stays. With nothing from the hook, `base` is
 * returned as it is.
 *
 * @internal
 */
export function applyRequestHookInit(
  base: RequestInit,
  { headers, credentials }: RequestHookInit,
): RequestInit {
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

/**
 * The `fetch` init for `url` with what the host's {@link RequestHook} adds,
 * as {@link applyRequestHookInit} applies it. Without a hook, or with nothing
 * from it, `base` is returned as it is.
 *
 * @throws `RequestHookError` when the hook fails or gives anything malformed;
 *   the caller maps it as it maps a `fetch` that fails.
 *
 * @beta
 */
export async function withRequestHook(
  hook: RequestHook | undefined,
  url: string,
  base: RequestInit,
): Promise<RequestInit> {
  return applyRequestHookInit(base, await resolveRequestHook(hook, url));
}
