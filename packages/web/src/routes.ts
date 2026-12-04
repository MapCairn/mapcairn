// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import {
  index,
  layout,
  type RouteConfig,
  route,
} from "@react-router/dev/routes";
import { designGuideRoutes } from "./designGuideRoutes";

/**
 * The routes React Router still serves: the product page at `/`
 * (`product.tsx`, English only, no services and no map code), the playground at
 * `/map` (`map.tsx`, which draws the `<mapcairn-map>` element) inside the app
 * layout that builds the services (`app.tsx`), and `log-error.ts`, the only
 * route with a real per-request `action` (see
 * `adapters/errorReporting/BeaconErrorReporter.ts`). The style guide at
 * `/design` exists only in development and e2e builds (see
 * `designGuideRoutes.ts`), inside the app layout like the playground. The
 * Worker answers every other page and file itself (`server/app.ts`): the
 * privacy page and the text files (`robots.txt`, `sitemap.xml`, `llms.txt`,
 * `llms-full.txt` and `index.md`, the product page as Markdown), and it hands
 * React Router only the paths in `server/reactRouterPaths.ts`, which a test
 * keeps equal to this table. A link to the map from before it moved to `/map`
 * keeps its state in the hash, which the server never sees, so the product page
 * sends it on in the browser (`app/mapLinkRedirect.ts`).
 */
export default [
  index("./routes/product.tsx"),
  layout("./routes/app.tsx", [
    ...designGuideRoutes(import.meta.env.MODE),
    route("map", "./routes/map.tsx"),
  ]),
  route("log-error", "./routes/log-error.ts"),
] satisfies RouteConfig;
