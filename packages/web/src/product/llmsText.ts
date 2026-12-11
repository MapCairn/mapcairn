// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { EN_GB_CATALOGUE } from "@mapcairn/core";
import {
  DOCS_URL,
  PLAYGROUND_PATH,
  SITE_URL,
  SOURCE_REPOSITORY_URL,
} from "../constants/siteConfig";
import {
  CAIRN_LINE,
  DISCUSSIONS_LINK,
  EXAMPLE_APP_LINK,
  INSTALL_OPTIONS,
  lineToText,
  NPM_ACTION,
  PUBLIC_SERVICES_NOTE,
  RELEASE_NOTES_LINK,
  SECURITY_LINK,
  STATUS_LINE,
  STORYBOOK_LINK,
  TAGLINE,
} from "./productContent";
import { productMarkdown } from "./productMarkdown";

/*
 * `/llms.txt` and `/llms-full.txt`, in the llmstxt.org layout: an h1, a
 * one-sentence summary as a blockquote, a few plain paragraphs, then sections
 * of links with a note each. The product comes first and the playground
 * second. Both files are built from the product page's own content and the
 * catalogue's English text, so they cannot drift from what the pages say.
 */

/** A file in the repository as raw Markdown, which a model reads best. */
function rawFile(path: string): string {
  return `${SOURCE_REPOSITORY_URL.replace("https://github.com/", "https://raw.githubusercontent.com/")}/main/${path}`;
}

/** A page of the documentation site, as its Markdown copy. */
function docsPage(path: string): string {
  return `${DOCS_URL}${path}.md`;
}

/** The one-sentence summary. */
const SUMMARY =
  "MapCairn is an open-source SDK, under the Apache-2.0 licence, for building accessible, privacy-respecting map applications on MapLibre GL JS, as one standard custom element that works in any framework or none.";

/** What MapCairn is, what it is not, and how to use it today, in plain words. */
const DETAILS = `It gives a team a complete map interface, open data layers defined as data, measuring and drawing tools, and a design system, with every service behind a small interface (a port) that a host implements with its own adapter. It is not a hosted service, a dataset or a GIS analysis engine, and MapLibre GL JS is its only map engine.

It is installed as one package, \`@mapcairn/sdk\`, with the package manager you use:

\`\`\`bash
${INSTALL_OPTIONS.map((option) => option.command).join("\n")}
\`\`\`

The package re-exports the map element, the logic and the design tokens from its root, and the MapLibre adapter at \`@mapcairn/sdk/adapter-maplibre\`; \`maplibre-gl\` is a required peer, and the root never imports the engine. The individual packages (\`@mapcairn/core\`, \`@mapcairn/map\`, \`@mapcairn/theme\` and \`@mapcairn/adapter-maplibre\`) are the advanced option, for a host that wants fewer dependencies. The source is on GitHub (linked below), with an example app in \`examples/embed\` (${EXAMPLE_APP_LINK.href}). The licence allows commercial use, and an app built with the SDK keeps its own source and licence. ${STATUS_LINE}`;

/** The playground's description, the same words its page renders for crawlers. */
const PLAYGROUND_SUMMARY = EN_GB_CATALOGUE["host.map.summary"];

/** The guides and documents as Markdown: the documentation site's copies and the repository's raw files. */
const DOCUMENTS: readonly (readonly [string, string, string])[] = [
  [
    "README",
    rawFile("README.md"),
    "what the SDK offers, how to install and embed it, and the packages",
  ],
  [
    "Embedding walkthrough",
    docsPage("guides/embed-a-map"),
    "the whole embedding app, file by file, with what each part does",
  ],
  [
    "Embedding and extending",
    docsPage("guides/extending"),
    "embedding the SDK in an app, and adding basemaps, search and routing providers and adapters",
  ],
  [
    "Layer definitions",
    docsPage("guides/layer-definitions"),
    "what a data layer definition holds, with a working example for each kind of layer",
  ],
  [
    "Serving layers",
    docsPage("guides/serving-layers"),
    "which layer kind to serve from your own server, with OGC API Features, WMS and WMTS examples",
  ],
  [
    "Content Security Policy",
    docsPage("guides/content-security-policy"),
    "the directives a page hosting the SDK needs, and why",
  ],
  [
    "Licence guide",
    docsPage("guides/licence"),
    "what Apache-2.0 means for an app that uses the SDK",
  ],
  [
    "Public API",
    docsPage("guides/public-api"),
    "what counts as the public API of the five packages, and how a change to it is reported",
  ],
  [
    "Changelog",
    rawFile("CHANGELOG.md"),
    "what changed in each release, and what to change when you upgrade",
  ],
  [
    "Translating the SDK",
    docsPage("guides/translate-the-sdk"),
    "using the SDK in another language and offering a choice of languages",
  ],
  [
    "Capability matrix",
    docsPage("guides/capability-matrix"),
    "what a GIS application needs, and what MapCairn has, partly has or lacks",
  ],
  [
    "Architecture",
    rawFile("ARCHITECTURE.md"),
    "layers, ports and adapters, the map adapter and data layers",
  ],
  [
    "Design system",
    rawFile("DESIGN.md"),
    "tokens, layout slots and accessibility contracts",
  ],
  [
    "Roadmap",
    rawFile("ROADMAP.md"),
    "where the project is going, and what it will not do",
  ],
];

/** The links of `/llms.txt`, by section. */
function linkSections(): string {
  const docs = DOCUMENTS.map(
    ([name, address, note]) => `- [${name}](${address}): ${note}.`,
  ).join("\n");
  return `## Product

- [MapCairn](${SITE_URL}/): the product page: what the SDK is, who it is for, the embedding example, when it fits and the licence.
- [Product page as Markdown](${SITE_URL}/index.md): the same page as plain Markdown.

## Playground

- [Map playground](${SITE_URL}${PLAYGROUND_PATH}): ${PLAYGROUND_SUMMARY} A link can carry the view, the basemap and the layers in the part after #, for example ${SITE_URL}${PLAYGROUND_PATH}#map=11.00/-33.92000/18.42000.
- Public services: ${PUBLIC_SERVICES_NOTE}
- WebMCP: in a browser that offers \`document.modelContext\`, the playground registers tools an agent in that browser can call to work the map, such as searching for a place or measuring. A place name given to one is sent to the search service, as the privacy policy says.

## Docs

- [Documentation site](${DOCS_URL}): the SDK's documentation, built at deploy time from Markdown, with no third party.
- [Documentation index](${DOCS_URL}llms.txt): every documentation page as a plain Markdown file, with a one-line description and its size, and the documentation's full text split by area into files of a bounded size.
- [Documentation pages as data](${DOCS_URL}pages.json): every page with its title, address, description, headings and Markdown, as JSON.
- [${STORYBOOK_LINK.text}](${STORYBOOK_LINK.href}): the workbench of the map element's interface, drawn state by state.
- [API catalogue as data](${DOCS_URL}api.json): every export of the SDK packages with its signature and first sentence, as JSON.
${docs}

## Policies and source

- [Privacy policy](${SITE_URL}/privacy): what the reference site stores and sends, and to whom.
- [Source code](${SOURCE_REPOSITORY_URL}): the repository, open source under the Apache-2.0 licence, which allows commercial use.
- [${RELEASE_NOTES_LINK.text}](${RELEASE_NOTES_LINK.href}): what changed in each release.
- [${SECURITY_LINK.text}](${SECURITY_LINK.href}): how to report a vulnerability.
- [${DISCUSSIONS_LINK.text}](${DISCUSSIONS_LINK.href}): questions and answers in public.
- [${NPM_ACTION.text}](${NPM_ACTION.href}): the package page of \`@mapcairn/sdk\`.

## Optional

- [Full text](${SITE_URL}/llms-full.txt): this file with the product page's whole text.`;
}

/** The body of `/llms.txt`. */
export function llmsText(): string {
  return `# MapCairn

> ${SUMMARY}

${lineToText(CAIRN_LINE)}

${TAGLINE}

${DETAILS}

${linkSections()}
`;
}

/** The body of `/llms-full.txt`: the links, then the product page's whole text. */
export function llmsFullText(): string {
  return `${llmsText()}
---

${productMarkdown()}`;
}
