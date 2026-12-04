// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors

/** The path an uptime monitor requests. */
export const HEALTH_PATH = "/health";

/** The methods the health endpoint answers. */
const HEALTH_METHODS = "GET, HEAD";

const HEALTH_HEADERS = {
  "Content-Type": "application/json",
  "Cache-Control": "no-store",
} as const;

const METHOD_NOT_ALLOWED = 405;

/**
 * Answers a liveness request.
 * @remarks Liveness only: the Worker is running and reachable. It reads no
 *   binding, sets no cookie, counts nothing and names no version, so it is
 *   safe to expose and cheap to poll. The Worker's app sends only `HEALTH_PATH` here,
 *   ahead of the redirects and every page, so no locale, Content-Security-Policy
 *   nonce or not-found handling can reach it.
 */
export function answerHealth(request: Request): Response {
  if (request.method === "GET") {
    return new Response(JSON.stringify({ status: "ok" }), {
      headers: HEALTH_HEADERS,
    });
  }
  if (request.method === "HEAD") {
    return new Response(null, { headers: HEALTH_HEADERS });
  }
  return new Response(null, {
    status: METHOD_NOT_ALLOWED,
    headers: { ...HEALTH_HEADERS, Allow: HEALTH_METHODS },
  });
}
