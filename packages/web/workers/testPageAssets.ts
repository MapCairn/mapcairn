// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import type { PageAssetsByEntry } from "../src/server/pageAssets";

/**
 * Stand-in for the page assets module (`virtual:mapcairn/page-assets`) in unit
 * tests, which do not run the client build that names the hashed files.
 */
const assets: PageAssetsByEntry = {
  privacy: {
    script: "/assets/js/page-privacy-test.js",
    preload: ["/assets/js/shared-test.js"],
    css: ["/assets/css/page-privacy-test.css"],
    dev: false,
  },
  product: {
    script: "/assets/js/page-product-test.js",
    preload: [],
    css: ["/assets/css/page-product-test.css"],
    dev: false,
  },
  error: {
    script: "/assets/js/page-error-test.js",
    preload: ["/assets/js/shared-test.js"],
    css: ["/assets/css/page-error-test.css"],
    dev: false,
  },
  map: {
    script: "/assets/js/page-map-test.js",
    preload: ["/assets/js/shared-test.js", "/assets/js/elements-test.js"],
    css: ["/assets/css/page-map-test.css"],
    dev: false,
  },
  design: {
    script: "/assets/js/page-design-test.js",
    preload: ["/assets/js/shared-test.js", "/assets/js/elements-test.js"],
    css: ["/assets/css/page-design-test.css"],
    dev: false,
  },
};

export default assets;
