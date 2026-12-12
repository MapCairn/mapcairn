// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import type { RequestHook } from "@mapcairn/core";

/**
 * A request hook for a host whose own server needs a signed-in person: it adds
 * a bearer token to a request for `apiOrigin` and leaves every other request,
 * a public basemap's or a provider's, exactly as the SDK sends it. Pass the
 * result as `requestInit` to the layer source, the search and routing
 * providers and the map adapter.
 *
 * `getToken` is called for each request, so it can refresh a token that is
 * about to expire. The SDK never keeps what the hook returns.
 */
export function signedInRequests(
  apiOrigin: string,
  getToken: () => Promise<string>,
): RequestHook {
  return async ({ url }) => {
    if (!URL.canParse(url) || new URL(url).origin !== apiOrigin) {
      return undefined;
    }
    return { headers: { Authorization: `Bearer ${await getToken()}` } };
  };
}
