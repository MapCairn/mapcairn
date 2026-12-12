// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import chrome from "../../../scripts/siteChrome.json";
import { BASE_URL, SITE_ORIGIN } from "./siteConfig";

/** Where the blog lives on this site, with its trailing slash; the Docs link does not stand for it. */
export const BLOG_PATH = `${BASE_URL}blog/`;

/** One link of the header: its label and where it goes. */
export interface HeaderLink {
  readonly text: string;
  readonly href: string;
  /** True for a section of this site, which is marked as current on its pages. */
  readonly current?: boolean;
  /** A path inside this link's section that belongs to another link instead. */
  readonly except?: string;
}

/**
 * A link of the shared chrome as this site writes it: a page of this site as
 * its path under the base path, a page of the reference site as its full
 * address, because it is on another origin, and anything else as it is.
 * @param href - The address in `scripts/siteChrome.json`, always absolute.
 */
export function chromeHref(href: string): string {
  return href.startsWith(`${SITE_ORIGIN}/`)
    ? `${BASE_URL}${href.slice(SITE_ORIGIN.length + 1)}`
    : href;
}

/** Where the brand links: the reference site's front page, the product page, which is not this site's front page. */
export const HOME_HREF = chromeHref(chrome.home);

/** The sections of this site a header link stands for, by the path it links. */
const SECTIONS: Readonly<Record<string, Partial<HeaderLink>>> = {
  [BASE_URL]: { current: true, except: BLOG_PATH },
  [BLOG_PATH]: { current: true },
};

/**
 * The header's links, in the order the product page's header has them. Both
 * sites read the list from `scripts/siteChrome.json`, so the labels, the order
 * and the targets are one thing; this adds which links stand for a section of
 * this site.
 */
export const HEADER_LINKS: readonly HeaderLink[] = chrome.header.map(
  ({ text, href }) => {
    const local = chromeHref(href);
    return { text, href: local, ...SECTIONS[local] };
  },
);

/**
 * The `aria-current` value for a header link. Docs and Blog each stand for a
 * section, so on any page inside it the value is `true` (the current section)
 * and only on the link's own page is it `page`, which says this very page.
 * The blog's pages are in the Blog section, not the Docs one.
 * @param link - The header link.
 * @param pathname - The path of the page being read.
 */
export function ariaCurrentFor(
  link: HeaderLink,
  pathname: string,
): "page" | "true" | undefined {
  if (!link.current || !pathname.startsWith(link.href)) {
    return undefined;
  }
  if (link.except && pathname.startsWith(link.except)) {
    return undefined;
  }
  return pathname === link.href ? "page" : "true";
}
