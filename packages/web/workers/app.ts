// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors

import pageAssets from "virtual:mapcairn/page-assets";
import { createRequestHandler } from "react-router";
import { createApp } from "../src/server/app";

const mode = import.meta.env?.MODE ?? "production";

/**
 * The Cloudflare Workers entry point: the Hono app (`src/server/app.tsx`)
 * wired to the build. React Router's built server bundle answers the paths
 * still on it; everything else is answered by the app. There are no
 * Cloudflare bindings to thread through, so the request is passed on with no
 * `RouterContextProvider`.
 */
export default createApp({
  pageAssets,
  reactRouter: createRequestHandler(
    () => import("virtual:react-router/server-build"),
    mode,
  ),
  mode,
  development: import.meta.env?.DEV ?? false,
}) satisfies ExportedHandler;
