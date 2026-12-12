// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import chrome from "../../../scripts/siteChrome.json";
import { chromeHref } from "./headerLinks";
import { LLMS_FILE, LLMS_LABEL } from "./markdownLinks";
import { BASE_URL } from "./siteConfig";

/** Text made safe to put inside an HTML attribute or an element. */
function escapeHtml(text: string): string {
  return text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

/**
 * A footer link as HTML, which the framework leaves as written, with its text
 * and address escaped.
 * @param link - The link.
 */
export function footerAnchor({ text, href }: FooterLink): string {
  return `<a class="footer__link-item" href="${escapeHtml(href)}">${escapeHtml(text)}</a>`;
}

/** One link of the footer: its label and where it goes. */
export interface FooterLink {
  readonly text: string;
  readonly href: string;
}

/** GitHub Sponsors, which only this site's footer links. */
const SPONSOR_URL = "https://github.com/sponsors/MapCairn";

/**
 * The footer's links, in order: the list the reference site's footer has
 * (`scripts/siteChrome.json`) without its link to this site's own front page,
 * then the two this site adds, the sponsor page
 * and the index of Markdown copies, which only a documentation page has a
 * use for.
 */
export const FOOTER_LINKS: readonly FooterLink[] = [
  ...chrome.footer
    .map(({ text, href }) => ({ text, href: chromeHref(href) }))
    .filter(({ href }) => href !== BASE_URL),
  { text: "Sponsor MapCairn", href: SPONSOR_URL },
  { text: LLMS_LABEL, href: `${BASE_URL}${LLMS_FILE}` },
];
