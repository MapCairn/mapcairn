// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import {
  DOCS_URL,
  REDIRECTED_HOSTNAMES,
  SITE_URL,
} from "../constants/siteConfig";

/**
 * The path the documentation had on this origin before it had its own. Like
 * every route (`matchPath`) it matches in any letter case and after any number
 * of leading slashes, and only as a whole segment, so `/docsify` is not it.
 */
const DOCS_PREFIX = /^\/+docs(?=\/|$)/i;

/** The status of a redirect that is for good. */
const PERMANENT_REDIRECT = 301;

/**
 * The address of `path` and `search` on `base`'s origin. The address is joined
 * as text with exactly one leading slash on the path, never parsed against the
 * base: a path such as `//example.com` would otherwise be read as another
 * host and make the redirect leave the site.
 */
function addressOn(base: string, path: string, search: string): string {
  return `${new URL(base).origin}/${path.replace(/^\/+/, "")}${search}`;
}

/**
 * The address a page request should be sent to for good, or null when this
 * Worker answers it. A path under `/docs` goes to the documentation site on
 * any hostname, and any other path on a redirected hostname goes to the same
 * path on {@link SITE_URL}.
 */
function permanentTarget(url: URL): string | null {
  const { pathname, search } = url;
  if (DOCS_PREFIX.test(pathname)) {
    return addressOn(DOCS_URL, pathname.replace(DOCS_PREFIX, ""), search);
  }
  if (REDIRECTED_HOSTNAMES.includes(url.hostname)) {
    return addressOn(SITE_URL, pathname, search);
  }
  return null;
}

/**
 * Permanently redirects a page request that belongs on another address, or
 * returns null for any other request.
 * @remarks The address carries no fragment, so the browser keeps the
 *   visitor's own (the map view, basemap and layers live in it). Only GET and
 *   HEAD are redirected: a report from a page still open on a redirected
 *   address is a POST, which the app accepts from every origin it serves.
 */
export function redirectMovedPage(request: Request): Response | null {
  const isPageRequest = request.method === "GET" || request.method === "HEAD";
  if (!isPageRequest) {
    return null;
  }
  const target = permanentTarget(new URL(request.url));
  return target === null ? null : Response.redirect(target, PERMANENT_REDIRECT);
}
