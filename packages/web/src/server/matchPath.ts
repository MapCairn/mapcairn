// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors

/**
 * The path the Worker's routes are matched on: the request's path in lower
 * case, with each empty segment (a trailing or doubled slash) dropped, so
 * `/Privacy/` and `/MAP` reach the pages they always did. Only the match uses
 * it: a handler gets the request as it came, query string and case included.
 */
export function matchPath(request: Request): string {
  const segments = new URL(request.url).pathname
    .toLowerCase()
    .split("/")
    .filter((segment) => segment !== "");
  return `/${segments.join("/")}`;
}
