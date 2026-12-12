// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import chrome from "../../../scripts/siteChrome.json";
import { chromeHref } from "./headerLinks";
import { LLMS_FILE, LLMS_LABEL } from "./markdownLinks";
import { BASE_URL } from "./siteConfig";

/** One link of the footer: its label and where it goes. */
export interface FooterLink {
  readonly text: string;
  readonly href: string;
}

/** GitHub Sponsors, which only this site's footer links. */
const SPONSOR_URL = "https://github.com/sponsors/MapCairn";

/**
 * The footer's links, in order: the list the reference site's footer has
 * (`scripts/siteChrome.json`), then the two this site adds, the sponsor page
 * and the index of Markdown copies, which only a documentation page has a
 * use for.
 */
export const FOOTER_LINKS: readonly FooterLink[] = [
  ...chrome.footer.map(({ text, href }) => ({ text, href: chromeHref(href) })),
  { text: "Sponsor MapCairn", href: SPONSOR_URL },
  { text: LLMS_LABEL, href: `${BASE_URL}${LLMS_FILE}` },
];
