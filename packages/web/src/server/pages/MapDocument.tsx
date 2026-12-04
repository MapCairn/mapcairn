/** @jsxImportSource hono/jsx */
// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { EN_GB_CATALOGUE } from "@mapcairn/core";
import { MAP_REGION_ID } from "../../app/mapElementContent";
import { hiddenWithoutScripts, mapStage } from "../../app/shell.css";
import { buildPageMeta, type PageTag } from "../../buildPageMeta";
import { PLAYGROUND_PATH, SITE_URL } from "../../constants/siteConfig";
import type { HeadLink } from "../../headLinks";
import {
  BRAND_TEMPLATE_ATTRIBUTE,
  MAP_STAGE_ATTRIBUTE,
} from "../../host/pageMarkup";
import { ENGLISH } from "../../i18n/hostLanguages";
import { englishTitle, MAP_TITLE } from "../../i18n/pageTitle";
import {
  breadcrumbNode,
  HOME_CRUMB,
  jsonLdGraph,
  playgroundNode,
  websiteNode,
} from "../../structuredData";
import { Brand } from "../Brand";
import { Document } from "../Document";
import type { PageAssets } from "../pageAssets";
import { SkipLink } from "../parts/SkipLink";
import { VisuallyHidden } from "../parts/VisuallyHidden";
import { MapPlaceholder } from "./MapPlaceholder";

/** The playground's canonical URL. */
const MAP_URL = `${SITE_URL}${PLAYGROUND_PATH}`;

/** What the playground is, in the words its page gives readers that do not run it. */
const MAP_DESCRIPTION = EN_GB_CATALOGUE["host.map.summary"];

/** The host of the default basemap's tiles, which only this page uses. */
const TILE_HOST = "https://tiles.openfreemap.org";

/**
 * The playground's title, description, Open Graph and Twitter tags and
 * structured data (a `WebApplication`, the site and the trail back to the
 * product page), through the same `buildPageMeta` every page uses. The server
 * writes the English title and the browser shows it in the visitor's language
 * (`followHostLanguage`); the description and the other tags are read by
 * crawlers and link previews, not shown in the app, so they stay English.
 */
export const MAP_TAGS: readonly PageTag[] = buildPageMeta({
  title: englishTitle(MAP_TITLE),
  description: MAP_DESCRIPTION,
  url: MAP_URL,
  image: "map",
  structuredData: jsonLdGraph([
    websiteNode(),
    playgroundNode(MAP_DESCRIPTION),
    breadcrumbNode([HOME_CRUMB, { name: "Playground", url: MAP_URL }]),
  ]),
});

/**
 * The canonical link and a preconnect to the default basemap's tile host. Only
 * this page loads tiles, so only it opens the connection; OpenStreetMap tiles
 * are needed only after the reader picks Streets, so they get none.
 */
export const MAP_LINKS: readonly HeadLink[] = [
  { rel: "canonical", href: MAP_URL },
  { rel: "preconnect", href: TILE_HOST, crossOrigin: "anonymous" },
];

/** Props for {@link MapDocument}. */
export interface MapDocumentProps {
  readonly nonce: string;
  readonly assets: PageAssets;
}

/**
 * The playground at `/map` as a whole document.
 *
 * @remarks The server writes a static shell only: the skip link (the first
 *   focusable element), the page's hidden h1 and the playground's description
 *   in a `header` (so they are inside a landmark, like everything else on the
 *   page) and the stage, a `main` in the map's background colour holding the
 *   decorative skeleton from `chromeSkeletonHtml` (the search pill, map
 *   controls and credits button in their final places). The map element is made
 *   in the browser, because it depends on stored settings and device
 *   preferences the server cannot know. The page's script keeps the placeholder
 *   up until the element has drawn, and the element's own `main` (it draws the
 *   page's landmark) then takes its box. The brand lockup waits in a template,
 *   which the script clones into the element.
 */
export function MapDocument({ nonce, assets }: MapDocumentProps) {
  return (
    <Document nonce={nonce} tags={MAP_TAGS} links={MAP_LINKS} assets={assets}>
      <SkipLink
        targetId={MAP_REGION_ID}
        messageKey="ui.skipToMap"
        class={hiddenWithoutScripts}
      >
        {ENGLISH.t("ui.skipToMap", {})}
      </SkipLink>
      <header>
        <VisuallyHidden as="h1">MapCairn</VisuallyHidden>
        <VisuallyHidden as="p" messageKey="host.map.summary">
          {ENGLISH.t("host.map.summary", {})}
        </VisuallyHidden>
      </header>
      <div class={mapStage} {...{ [MAP_STAGE_ATTRIBUTE]: "" }}>
        <MapPlaceholder messages={ENGLISH} />
        <template {...{ [BRAND_TEMPLATE_ATTRIBUTE]: "" }}>
          <Brand />
        </template>
      </div>
    </Document>
  );
}
