// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import {
  buildContentSecurityPolicy,
  SECURITY_HEADERS,
} from "../constants/securityHeaders";

/**
 * A page the Worker renders, as a response: the markup with exactly
 * `Content-Type: text/html`, the Content-Security-Policy for this request's
 * nonce and `Cache-Control: no-cache`.
 *
 * @remarks The policy is set here, before the security headers middleware sees
 *   the response, so the nonce-free default is not applied over it. Pages link
 *   hashed assets, so a stale page would point at old bundles; `no-cache`
 *   revalidates every visit, where `no-store` would also bar the back/forward
 *   cache. `development` relaxes the policy for the Vite dev server only.
 */
export function pageResponse(
  html: string,
  options: {
    readonly nonce: string;
    readonly development: boolean;
    readonly status?: number;
  },
): Response {
  return new Response(html, {
    status: options.status ?? 200,
    headers: {
      "Content-Type": "text/html",
      "Content-Security-Policy": buildContentSecurityPolicy(options.nonce, {
        development: options.development,
      }),
      "Cache-Control": "no-cache",
    },
  });
}

/**
 * Adds this app's `SECURITY_HEADERS` to `response`, filling in only the ones
 * `response` does not already set.
 * @remarks `public/_headers` reaches only responses served straight from the
 *   static assets, so the Worker adds the headers to the responses it renders
 *   itself. A header already set wins, so the per-request, nonce-bearing
 *   `Content-Security-Policy` of a page survives; a response with none gets the
 *   nonce-free default.
 */
export function withSecurityHeaders(response: Response): Response {
  const headers = new Headers(response.headers);
  for (const [name, value] of Object.entries(SECURITY_HEADERS)) {
    if (!headers.has(name)) {
      headers.set(name, value);
    }
  }
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}
