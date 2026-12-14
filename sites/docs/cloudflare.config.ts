// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { bindings, defineConfig } from "cf/config";

/**
 * The documentation site's Worker, read by `cf build` and `cf deploy`
 * through the Cloudflare Vite plugin (`vite.config.mts`). The static assets
 * are the output of the Docusaurus build (`build/`), and they answer every
 * address but the MCP endpoint, `/mcp`, without running any code. Only that
 * path runs the Worker (`workers/app.ts`, which `app.test.ts` keeps equal to
 * `runWorkerFirst`), which reads the build's files through the `ASSETS`
 * binding.
 *
 * The Worker owns `docs.mapcairn.org` as a Custom Domain, and keeps
 * `docs.mapcairn.com` attached until a redirect on that zone replaces it. It
 * serves the assets from the root of the first. The reference site's Worker redirects the old
 * `/docs/...` addresses on its own hostnames here, so a link in a published
 * README keeps working. The settings follow the reference site's Worker
 * (`packages/web/cloudflare.config.ts`) wherever they apply.
 *
 * The hostname and the paths are written here and not imported, because `cf`
 * loads this file as a bare ES module, which resolves no extensionless import.
 * `siteConfig.test.ts` keeps the hostname equal to `src/siteConfig.ts`.
 */
const compatibilityDate = "2026-09-08";
const hostname = "docs.mapcairn.org";
const previousHostname = "docs.mapcairn.com";
/**
 * The share of requests whose logs and traces are kept. One in ten is enough
 * to see how the site behaves, and keeps the stored volume small. A trace
 * adds the address, the user agent and the body sizes to what the invocation
 * log keeps, so a lower rate also keeps fewer records of who asked.
 */
const headSamplingRate = 0.1;

export default defineConfig({
  worker: {
    name: "mapcairn-docs",
    compatibilityDate,
    entrypoint: "./workers/app.ts",
    assets: {
      htmlHandling: "auto-trailing-slash",
      notFoundHandling: "404-page",
      runWorkerFirst: ["/mcp"],
    },
    env: { ASSETS: bindings.assets() },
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
      traces: {
        enabled: true,
        headSamplingRate,
        persist: true,
      },
      issues: { enabled: true },
    },
    domains: [hostname, previousHostname],
  },
});
