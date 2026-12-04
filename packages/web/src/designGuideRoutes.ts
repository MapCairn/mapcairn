// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { type RouteConfigEntry, route } from "@react-router/dev/routes";
import {
  DESIGN_GUIDE_PATH,
  DESIGN_HOST_THEME_PATH,
  DESIGN_TWO_MAPS_PATH,
  isDesignGuideEnabled,
} from "./designGuidePaths";

/**
 * The style guide's route entries for a build mode: the page, the two-maps
 * page and the host theme stylesheets, in development and e2e builds, none
 * otherwise.
 *
 * @remarks `routes.ts` spreads this with `import.meta.env.MODE`, which React
 *   Router's config loader sets from the build's `--mode`. Without the entry
 *   the route module is never bundled, so a production request for `/design`
 *   falls through to the ordinary not-found page, and
 *   `scripts/verifyNoTestSeam.mjs` proves the page's marker is absent from
 *   the production build. This module must stay free of `@mapcairn/*` and
 *   `.css.ts` imports: the config loader runs it with no Vite plugins.
 */
export function designGuideRoutes(
  mode: string | undefined,
): RouteConfigEntry[] {
  return isDesignGuideEnabled(mode)
    ? [
        route(DESIGN_GUIDE_PATH, "./routes/design.tsx"),
        route(DESIGN_TWO_MAPS_PATH, "./routes/design.two-maps.tsx"),
        route(DESIGN_HOST_THEME_PATH, "./routes/design.host-theme.ts"),
      ]
    : [];
}
