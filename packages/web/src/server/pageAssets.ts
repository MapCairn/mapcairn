// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { isDesignGuideEnabled } from "../designGuidePaths";

/**
 * The client entry of each page the Worker renders, as a path from the
 * `packages/web` folder. `vite/pageAssets.ts` builds one chunk for each, and
 * the Worker names the file a page loads by the key. A page's entry imports
 * plain TypeScript and the stylesheets its markup uses, never a `.tsx` file.
 */
export const PAGE_ENTRY_FILES = {
  privacy: "src/client/privacy.ts",
  error: "src/client/error.ts",
  product: "src/client/product.ts",
  map: "src/client/map.ts",
} as const;

/**
 * The client entry the style guide's pages share. A development or e2e build
 * has it and a production build does not (`pageEntryFiles`), so the guide's
 * code is never in what a visitor downloads.
 */
export const DESIGN_GUIDE_ENTRY_FILES = {
  design: "src/client/design.ts",
} as const;

/** The name of a page's client entry. */
export type PageEntryName = keyof typeof PAGE_ENTRY_FILES;

/** The name of the style guide's client entry. */
export type DesignGuideEntryName = keyof typeof DESIGN_GUIDE_ENTRY_FILES;

/**
 * The entries a build in `mode` makes: the pages' own, and the style guide's
 * in a development or e2e build only.
 */
export function pageEntryFiles(
  mode: string | undefined,
): Readonly<Record<string, string>> {
  return isDesignGuideEnabled(mode)
    ? { ...PAGE_ENTRY_FILES, ...DESIGN_GUIDE_ENTRY_FILES }
    : PAGE_ENTRY_FILES;
}

/**
 * The module of the map package that only a dynamic `import()` reaches: the
 * map's private elements. The chunk it makes is fetched when a map mounts.
 */
const ELEMENTS_SOURCE = "/map/src/lit/elements.ts";

/**
 * For the entry of a page that draws a map, the source of a chunk that only a
 * dynamic `import()` reaches and that the page asks the browser to fetch beside
 * its own script anyway. Its stylesheet is linked too, which styles the
 * server's skeleton of the map's chrome from the first paint. Nothing else
 * lists it: such a chunk gets no
 * `modulepreload` of its own, and naming a chunk group for it would make other
 * chunks import it statically, which would run Lit on every page and on the
 * server.
 */
export const PRELOADED_MODULES: Readonly<
  Partial<Record<string, readonly string[]>>
> = {
  map: [ELEMENTS_SOURCE],
  design: [ELEMENTS_SOURCE],
};

/** What one page's head loads, as site-relative addresses. */
export interface PageAssets {
  /** The page's entry module. */
  readonly script: string;
  /** The chunks the entry imports, which the head asks the browser to fetch beside it. */
  readonly preload: readonly string[];
  /** The stylesheets of the entry, of every chunk it imports and of the chunks it preloads. */
  readonly css: readonly string[];
  /** True when the entry is served from source, and Vite's own client has to load first. */
  readonly dev: boolean;
}

/**
 * The assets of every page entry, as the virtual module
 * `virtual:mapcairn/page-assets` gives them. The style guide's entry is there
 * in a development or e2e build only.
 */
export type PageAssetsByEntry = Readonly<Record<PageEntryName, PageAssets>> &
  Readonly<Partial<Record<DesignGuideEntryName, PageAssets>>>;
