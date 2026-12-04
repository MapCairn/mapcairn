// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { DOCS_URL, PLAYGROUND_PATH, SITE_URL } from "../constants/siteConfig";
import { llmsFullText, llmsText } from "../product/llmsText";
import { productMarkdown } from "../product/productMarkdown";

/**
 * Cache policy for the generated text files; their bodies are built once and
 * never vary per request.
 */
const TEXT_CACHE_CONTROL = "public, max-age=3600";

/** A file the Worker serves from text built once at module scope. */
export interface TextRoute {
  readonly path: string;
  readonly contentType: string;
  readonly body: string;
}

const ROBOTS_TXT_BODY = `# MapCairn is open source. Search engines and AI crawlers are welcome to read
# every page; /llms.txt summarises the project for language models.
User-agent: *
Allow: /

Sitemap: ${SITE_URL}/sitemap.xml
Sitemap: ${DOCS_URL}sitemap.xml
`;

/**
 * Every page this site wants indexed, kept in step with the paths the Worker
 * serves by a test. There is no `lastmod`: nothing records when a page last
 * changed, and a guessed date would be wrong. The documentation site is on its
 * own hostname and writes its own sitemap, which `robots.txt` names.
 */
const SITEMAP_XML_BODY = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url>
    <loc>${SITE_URL}/</loc>
    <changefreq>weekly</changefreq>
    <priority>1.0</priority>
  </url>
  <url>
    <loc>${SITE_URL}${PLAYGROUND_PATH}</loc>
    <changefreq>weekly</changefreq>
    <priority>0.8</priority>
  </url>
  <url>
    <loc>${SITE_URL}/privacy</loc>
    <changefreq>yearly</changefreq>
    <priority>0.3</priority>
  </url>
</urlset>
`;

/**
 * The text files of the site: `robots.txt` (its `Sitemap:` lines come from
 * `SITE_URL`, so they cannot drift from the production origin), the sitemap,
 * `llms.txt` and `llms-full.txt` for language models, and the product page as
 * Markdown at `index.md`, linked from the page with
 * `<link rel="alternate" type="text/markdown">`.
 */
export const TEXT_ROUTES: readonly TextRoute[] = [
  {
    path: "/robots.txt",
    contentType: "text/plain; charset=utf-8",
    body: ROBOTS_TXT_BODY,
  },
  {
    path: "/sitemap.xml",
    contentType: "application/xml; charset=utf-8",
    body: SITEMAP_XML_BODY,
  },
  {
    path: "/llms.txt",
    contentType: "text/plain; charset=utf-8",
    body: llmsText(),
  },
  {
    path: "/llms-full.txt",
    contentType: "text/plain; charset=utf-8",
    body: llmsFullText(),
  },
  {
    path: "/index.md",
    contentType: "text/markdown; charset=utf-8",
    body: productMarkdown(),
  },
];

/** The response for a text file: its body with its type and the shared cache policy. */
export function textResponse({ body, contentType }: TextRoute): Response {
  return new Response(body, {
    headers: {
      "Content-Type": contentType,
      "Cache-Control": TEXT_CACHE_CONTROL,
    },
  });
}
