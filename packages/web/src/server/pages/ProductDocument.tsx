/** @jsxImportSource hono/jsx */
// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { buildPageMeta, type PageTag } from "../../buildPageMeta";
import { PRODUCT_DESCRIPTION, SITE_URL } from "../../constants/siteConfig";
import type { HeadLink } from "../../headLinks";
import { ProductPage } from "../../product/ProductPage";
import { faqEntries, PRODUCT_TITLE } from "../../product/productContent";
import type { ReleaseFacts } from "../../product/releaseDate";
import {
  faqNode,
  jsonLdGraph,
  softwareSourceCodeNode,
  websiteNode,
} from "../../structuredData";
import { Document } from "../Document";
import type { PageAssets } from "../pageAssets";

/** The product page's canonical URL: the site's front page. */
const PRODUCT_URL = `${SITE_URL}/`;

/** The document's language: the page is English only, whatever the playground was set to. */
const PRODUCT_LANGUAGE = "en-GB";

/**
 * The product page's title, description, Open Graph and Twitter tags (with the
 * SDK's own preview image) and structured data: the site, the SDK's source code
 * and the questions the page answers, each answer on the page.
 */
export const PRODUCT_TAGS: readonly PageTag[] = buildPageMeta({
  title: PRODUCT_TITLE,
  description: PRODUCT_DESCRIPTION,
  url: PRODUCT_URL,
  image: "product",
  structuredData: jsonLdGraph([
    websiteNode(),
    softwareSourceCodeNode(PRODUCT_DESCRIPTION),
    faqNode(faqEntries()),
  ]),
});

/** The canonical link, and the page's text as Markdown for readers that prefer it. */
export const PRODUCT_LINKS: readonly HeadLink[] = [
  { rel: "canonical", href: PRODUCT_URL },
  {
    rel: "alternate",
    type: "text/markdown",
    href: "/index.md",
    title: "MapCairn product page as Markdown",
  },
];

/** Props for {@link ProductDocument}. */
export interface ProductDocumentProps {
  readonly nonce: string;
  readonly assets: PageAssets;
  /** The latest release, read from the changelog the site was built from. */
  readonly release: ReleaseFacts;
}

/**
 * The product page at `/` as a whole document: English only, with its
 * stylesheets linked and no script file. Its three inline scripts (the theme
 * bootstrap, the old map-link redirect and the copy buttons) are hashed in the
 * Content-Security-Policy.
 */
export function ProductDocument({
  nonce,
  assets,
  release,
}: ProductDocumentProps) {
  return (
    <Document
      nonce={nonce}
      fixedLanguage={PRODUCT_LANGUAGE}
      tags={PRODUCT_TAGS}
      links={PRODUCT_LINKS}
      assets={assets}
      stylesOnly
    >
      <ProductPage release={release} />
    </Document>
  );
}
