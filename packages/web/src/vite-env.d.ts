// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
/// <reference types="vite/client" />

/** The assets of each page's client entry in a server build, else null (`vite/pageAssets.ts`). */
declare module "virtual:mapcairn/page-assets" {
  import type { PageAssetsByEntry } from "./server/pageAssets";

  const assets: PageAssetsByEntry | null;
  export default assets;
}
