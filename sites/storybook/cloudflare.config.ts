// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { defineConfig } from "cf/config";

/**
 * The hosted Storybook workbench's Worker: static assets only, no Worker code.
 * It is read by `cf deploy`; the assets are the folder `pnpm run
 * storybook:site` assembles (`sites/storybook/build`: the static Storybook
 * build plus `health`, `robots.txt` and `_headers`, which are the Worker's
 * whole behaviour; `scripts/storybookSite.mjs` writes and checks them).
 *
 * The Worker owns `storybook.mapcairn.org` as a Custom Domain, and keeps
 * `storybook.mapcairn.com` attached until a redirect on that zone replaces it.
 * It serves the assets from the root of the first. It is a Worker of its own so the workbench's
 * headers (the preview is a same-origin frame with inline scripts) stay away
 * from the documentation site and the reference host, and a bad deploy here
 * cannot affect either. The other settings follow the documentation site's
 * Worker (`sites/docs/cloudflare.config.ts`).
 *
 * `cf` loads this file as a bare ES module, so the values are written here
 * and not imported.
 */
const compatibilityDate = "2026-09-08";
const hostname = "storybook.mapcairn.org";
const previousHostname = "storybook.mapcairn.com";
/**
 * The share of requests whose logs and traces are kept. One in ten is enough
 * to see how the site behaves, and keeps the stored volume small.
 */
const headSamplingRate = 0.1;

export default defineConfig({
  worker: {
    name: "mapcairn-storybook",
    compatibilityDate,
    assets: {
      htmlHandling: "auto-trailing-slash",
      notFoundHandling: "none",
    },
    workersDev: false,
    previewUrls: false,
    placement: { mode: "smart" },
    observability: {
      enabled: true,
      headSamplingRate,
      redactQueryString: true,
      logs: {
        enabled: true,
        headSamplingRate,
        invocationLogs: true,
        persist: true,
      },
      traces: { enabled: true, headSamplingRate, persist: true },
      issues: { enabled: true },
    },
    domains: [hostname, previousHostname],
  },
});
