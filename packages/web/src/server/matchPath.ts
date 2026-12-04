// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors

/**
 * The path the Worker's routes are matched on: the request's path in lower
 * case, with each empty segment (a trailing or doubled slash) dropped. React
 * Router matched this way, so `/Privacy/` and `/MAP` still reach the pages they
 * did before the Worker's own routes. Only the match uses it: a handler gets
 * the request as it came, query string and case included.
 */
export function matchPath(request: Request): string {
  const segments = new URL(request.url).pathname
    .toLowerCase()
    .split("/")
    .filter((segment) => segment !== "");
  return `/${segments.join("/")}`;
}
