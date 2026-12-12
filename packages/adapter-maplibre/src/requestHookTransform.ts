// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { type RequestHook, resolveRequestHook } from "@mapcairn/core";
import type { RequestParameters, RequestTransformFunction } from "maplibre-gl";

/**
 * Wraps the engine's request transform so each request it makes (tiles,
 * styles, sprites, glyphs) also carries the headers and credentials mode of
 * the host's `RequestHook`. The base transform runs first, and the hook's
 * headers replace a header of the same name in any case (the hook's names are
 * lower case).
 *
 * @remarks The engine has no `omit` mode: its requests send cookies to the
 *   same origin only, so a hook that asks for `omit` leaves that default.
 *   Without a hook the base transform is returned as it is, so nothing waits.
 *   A hook that throws or rejects fails the request with a `RequestHookError`.
 */
export function withRequestHook(
  base: RequestTransformFunction,
  hook: RequestHook | undefined,
): RequestTransformFunction {
  if (hook === undefined) {
    return base;
  }
  return async (url, resourceType) => {
    const params = (await base(url, resourceType)) ?? { url };
    const { headers, credentials } = await resolveRequestHook(hook, url);
    const result: RequestParameters = { ...params };
    if (headers) {
      const kept = Object.entries(params.headers ?? {}).filter(
        ([name]) => !(name.toLowerCase() in headers),
      );
      result.headers = { ...Object.fromEntries(kept), ...headers };
    }
    if (credentials === "include" || credentials === "same-origin") {
      result.credentials = credentials;
    }
    return result;
  };
}
