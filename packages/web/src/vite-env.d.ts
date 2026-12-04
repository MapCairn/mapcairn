// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
/// <reference types="vite/client" />

/** The assets of each page's client entry in a server build, else null (`vite/pageAssets.ts`). */
declare module "virtual:mapcairn/page-assets" {
  import type { PageAssetsByEntry } from "./server/pageAssets";

  const assets: PageAssetsByEntry | null;
  export default assets;
}
