// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors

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
} as const;

/** The name of a page's client entry. */
export type PageEntryName = keyof typeof PAGE_ENTRY_FILES;

/** What one page's head loads, as site-relative addresses. */
export interface PageAssets {
  /** The page's entry module. */
  readonly script: string;
  /** The chunks the entry imports, which the head asks the browser to fetch beside it. */
  readonly preload: readonly string[];
  /** The stylesheets of the entry and of every chunk it imports. */
  readonly css: readonly string[];
  /** True when the entry is served from source, and Vite's own client has to load first. */
  readonly dev: boolean;
}

/** The assets of every page entry, as the virtual module `virtual:mapcairn/page-assets` gives them. */
export type PageAssetsByEntry = Readonly<Record<PageEntryName, PageAssets>>;
