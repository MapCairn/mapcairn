// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import {
  PLAYGROUND_PATH,
  PRIVACY_PATH,
  PRODUCT_PATH,
} from "../constants/siteConfig";
import { reactRouterPaths } from "./reactRouterPaths";
import { TEXT_ROUTES } from "./textRoutes";

/**
 * Every page and file the Worker serves in a production build, as the sitemap
 * and `llms.txt` name them: no leading slash, and `""` for the index. React
 * Router's own data requests are left out.
 */
export function servedPaths(): string[] {
  return [
    ...reactRouterPaths().filter(
      (path) => !path.endsWith(".data") && path !== "/__manifest",
    ),
    PRODUCT_PATH,
    PLAYGROUND_PATH,
    PRIVACY_PATH,
    ...TEXT_ROUTES.map(({ path }) => path),
  ].map((path) => (path === "/" ? "" : path.slice(1)));
}
