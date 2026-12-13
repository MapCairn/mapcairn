// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import chrome from "../../../../scripts/siteChrome.json";
import { SITE_URL } from "../constants/siteConfig";

/** One link of the site's header or footer: its label and where it goes. */
export interface ChromeLink {
  readonly text: string;
  readonly href: string;
}

/**
 * A link of the shared chrome as this site writes it: a page of this site as
 * its path, so it stays on the origin in use, and anything else as the
 * address it has.
 * @param href - The address in `scripts/siteChrome.json`, always absolute.
 */
function localHref(href: string): string {
  return href.startsWith(`${SITE_URL}/`) ? href.slice(SITE_URL.length) : href;
}

function localLinks(links: readonly ChromeLink[]): readonly ChromeLink[] {
  return links.map(({ text, href }) => ({ text, href: localHref(href) }));
}

/**
 * The header's links, in order. They are one list in
 * `scripts/siteChrome.json`, which the documentation site's header and drawer
 * read too, so the two sites cannot offer different ways around.
 */
export const HEADER_LINKS: readonly ChromeLink[] = localLinks(chrome.header);

/**
 * One header link by its label in `scripts/siteChrome.json`, so a page that
 * offers a single link out of the shared list takes its address from there and
 * not from a copy. Throws when the list has no such label, which a rename in
 * the list would otherwise turn into a silent gap.
 * @param text - The link's label in the list, such as `Docs`.
 */
export function headerLink(text: string): ChromeLink {
  const found = HEADER_LINKS.find((link) => link.text === text);
  if (found === undefined) {
    throw new Error(`scripts/siteChrome.json has no header link "${text}".`);
  }
  return found;
}

/**
 * The footer's links, in order: the same list the documentation site's footer
 * starts with (`scripts/siteChrome.json`), which adds its own two after them.
 */
export const FOOTER_LINKS: readonly ChromeLink[] = localLinks(chrome.footer);
