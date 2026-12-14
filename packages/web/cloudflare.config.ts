// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { bindings, defineConfig } from "cf/config";

/**
 * The reference host's Worker, read by `cf dev`, `cf build` and `cf deploy`
 * and by the Cloudflare Vite plugin. The static assets are the output of the
 * client build, so there is no asset directory to name here.
 *
 * Modes: no mode is production, and `e2e` is the local end-to-end server
 * (`scripts/startE2e.mjs`), which has no routes.
 *
 * Every Worker's settings fit the Workers Free plan, which
 * `docs/guides/repository-reference.md` describes: nothing here is
 * paid-only. Preview URLs are set off explicitly, because leaving the setting
 * out would not turn off one a deployed Worker already has.
 */
const entrypoint = "./workers/app.ts";
const compatibilityDate = "2026-09-08";
const compatibilityFlags = ["nodejs_compat"];
const env = { ASSETS: bindings.assets() };
/**
 * The share of requests whose logs and traces are kept. One in ten is enough
 * to see how the site behaves, and keeps the stored volume small.
 */
const headSamplingRate = 0.1;

export default defineConfig(({ mode }) => {
  if (mode === "e2e") {
    return {
      worker: {
        name: "mapcairn",
        compatibilityDate,
        compatibilityFlags,
        entrypoint,
        workersDev: true,
        observability: {
          enabled: true,
          headSamplingRate: 1,
          logs: { enabled: true, invocationLogs: true, headSamplingRate: 1 },
          traces: { enabled: true, headSamplingRate: 1 },
        },
        env,
      },
    };
  }
  return {
    worker: {
      name: "mapcairn",
      compatibilityDate,
      compatibilityFlags,
      entrypoint,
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
      domains: [
        "mapcairn.org",
        "www.mapcairn.org",
        "mapcairn.com",
        "www.mapcairn.com",
        "mapcairn.timothybrits.co.za",
      ],
      env,
    },
  };
});
