// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { bindings, defineConfig } from "cf/config";

/**
 * The documentation site's Worker, read by `cf build` and `cf deploy`
 * through the Cloudflare Vite plugin (`vite.config.mts`). The static assets
 * are the output of the Docusaurus build (`build/`), and they answer every
 * file without running any code. The Worker (`workers/app.ts`, which
 * `app.test.ts` keeps equal to `runWorkerFirst`) runs for the MCP endpoint,
 * `/mcp`, and for a page's address, where it chooses between the page and its
 * Markdown copy by the `Accept` header. It reads the build's files through the
 * `ASSETS` binding.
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
 * The share of Worker requests traced, which are the requests to `/mcp` and to
 * a page's address. A trace adds the address, the user agent and the body sizes
 * to what the invocation log keeps, so one in ten is enough to see how the
 * Worker behaves.
 */
const traceSamplingRate = 0.1;

/**
 * What reaches the Worker before the files: every address that is not a file,
 * the MCP endpoint (`/mcp`) among them. A request the Worker does not see is served by
 * the static assets, which the Free plan does not count; each address below is
 * a Worker request. The files that cannot be a page's address are left out by
 * their folder (`/assets`) or extension, and `/health`, so a page view runs
 * the Worker and nothing else does. `app.test.ts` keeps the list as it is and
 * checks that no leaving-out pattern matches `MCP_PATH`.
 */
const runWorkerFirst = [
  "/*",
  "!/assets/*",
  "!/health",
  "!/*.md",
  "!/*.txt",
  "!/*.json",
  "!/*.xml",
  "!/*.svg",
  "!/*.html",
];

export default defineConfig({
  worker: {
    name: "mapcairn-docs",
    compatibilityDate,
    entrypoint: "./workers/app.ts",
    assets: {
      htmlHandling: "auto-trailing-slash",
      notFoundHandling: "404-page",
      runWorkerFirst,
    },
    env: { ASSETS: bindings.assets() },
    workersDev: false,
    previewUrls: true,
    placement: { mode: "smart" },
    observability: {
      enabled: true,
      headSamplingRate: 1,
      redactQueryString: true,
      logs: {
        enabled: true,
        headSamplingRate: 1,
        invocationLogs: true,
        persist: true,
      },
      traces: {
        enabled: true,
        headSamplingRate: traceSamplingRate,
        persist: true,
      },
      issues: { enabled: true },
    },
    domains: [hostname, previousHostname],
  },
});
