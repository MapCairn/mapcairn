/** @jsxImportSource hono/jsx */
// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { PrivacyPage } from "../../app/PrivacyPage";
import { buildPageMeta, type PageTag } from "../../buildPageMeta";
import { PRIVACY_PATH, SITE_URL } from "../../constants/siteConfig";
import type { HeadLink } from "../../headLinks";
import { englishTitle, PRIVACY_TITLE } from "../../i18n/pageTitle";
import {
  breadcrumbNode,
  HOME_CRUMB,
  jsonLdGraph,
  webPageNode,
  websiteNode,
} from "../../structuredData";
import type { OfferedCatalogues } from "../catalogues";
import { Document } from "../Document";
import type { PageAssets } from "../pageAssets";

/** This page's own meta description, distinct from the site-wide one. */
const PRIVACY_POLICY_DESCRIPTION =
  "MapCairn's privacy policy: a map with no accounts, no forms, and no server-side database of visitor data.";

/** The page's canonical URL, shared by its tags and its link. */
const PRIVACY_URL = `${SITE_URL}${PRIVACY_PATH}`;

/**
 * The page's `<title>`/`<meta>` tags, through the same `buildPageMeta` every
 * page uses, so its Open Graph, Twitter and JSON-LD tags (a `WebPage` and the
 * trail back to the product page) describe itself. The server always writes the
 * English title; the browser sets it in the visitor's language from the
 * template of that language. The description and the other tags are read by
 * crawlers and link previews, not shown in the app, so they stay English.
 */
export const PRIVACY_TAGS: readonly PageTag[] = buildPageMeta({
  title: englishTitle(PRIVACY_TITLE),
  description: PRIVACY_POLICY_DESCRIPTION,
  url: PRIVACY_URL,
  image: "map",
  structuredData: jsonLdGraph([
    websiteNode(),
    webPageNode(
      englishTitle(PRIVACY_TITLE),
      PRIVACY_POLICY_DESCRIPTION,
      PRIVACY_URL,
    ),
    breadcrumbNode([HOME_CRUMB, { name: "Privacy policy", url: PRIVACY_URL }]),
  ]),
});

/** The page's canonical `<link>`. */
export const PRIVACY_LINKS: readonly HeadLink[] = [
  { rel: "canonical", href: PRIVACY_URL },
];

/** Props for {@link PrivacyDocument}. */
export interface PrivacyDocumentProps {
  readonly nonce: string;
  readonly assets: PageAssets;
  readonly catalogues: OfferedCatalogues;
}

/** The privacy policy as a whole document, in every offered language. */
export function PrivacyDocument({
  nonce,
  assets,
  catalogues,
}: PrivacyDocumentProps) {
  return (
    <Document
      nonce={nonce}
      tags={PRIVACY_TAGS}
      links={PRIVACY_LINKS}
      assets={assets}
    >
      <PrivacyPage
        messages={catalogues.main}
        alternatives={catalogues.alternatives}
      />
    </Document>
  );
}
