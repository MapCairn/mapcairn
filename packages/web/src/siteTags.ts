// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { buildPageMeta, type PageTag } from "./buildPageMeta";
import { PRODUCT_DESCRIPTION, SITE_URL } from "./constants/siteConfig";
import { jsonLdGraph, websiteNode } from "./structuredData";

/**
 * The site's own title and tags, for a page with none of its own: the error
 * pages. They are read by crawlers and link previews, so they stay English.
 */
export function siteTags(): PageTag[] {
  return buildPageMeta({
    title: "MapCairn",
    description: PRODUCT_DESCRIPTION,
    url: `${SITE_URL}/`,
    image: "product",
    structuredData: jsonLdGraph([websiteNode()]),
  });
}
