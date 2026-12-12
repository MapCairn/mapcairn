// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import {
  BASE_URL,
  HOST_ORIGIN,
  REPOSITORY_URL,
  STORYBOOK_URL,
} from "./siteConfig";

/** Where the blog lives on this site; the Docs link does not stand for it. */
const BLOG_PATH = `${BASE_URL}blog/`;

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
 * The header's links, in the order the product page's header has them
 * (`HEADER_LINKS` in `packages/web/src/product/productContent.ts`): the
 * playground, the documentation, the blog, Storybook and the repository. `headerLinks.test.ts`
 * keeps the labels and the order equal to the product page's.
 */
export const HEADER_LINKS: readonly HeaderLink[] = [
  { text: "Playground", href: `${HOST_ORIGIN}/map` },
  { text: "Docs", href: BASE_URL, current: true, except: BLOG_PATH },
  { text: "Blog", href: BLOG_PATH, current: true },
  { text: "Storybook", href: STORYBOOK_URL },
  { text: "GitHub", href: REPOSITORY_URL },
];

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
