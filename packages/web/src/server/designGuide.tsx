/** @jsxImportSource hono/jsx */
// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { createThemeStylesheet } from "@mapcairn/theme";
import { HOST_THEMES } from "../designGuide/hostThemes";
import { DESIGN_GUIDE_MARKER } from "../designGuide/marker";
import {
  DESIGN_GUIDE_PATH,
  DESIGN_HOST_THEME_PATH,
  DESIGN_TWO_MAPS_PATH,
} from "../designGuidePaths";
import type { RegisterRoutes } from "./app";
import { DesignDocument, TwoMapsDocument } from "./pages/DesignDocument";

/**
 * The query that leaves the two maps without a `label`, so a browser test can
 * show what a page gets without it.
 */
export const UNLABELLED_QUERY = "unlabelled";

const NOT_FOUND = 404;
const SERVER_ERROR = 500;

/**
 * The style guide's routes: the guide, the two-maps page and the stylesheet
 * that `createThemeStylesheet` makes for each of its host themes, as a host
 * would serve its own from a route or a static file. The names a stylesheet
 * writes come from the same build as the page's own stylesheet, which is what
 * a host needs.
 *
 * @remarks `workers/app.ts` imports this behind a literal build-mode check, so
 *   a production build has none of it, and a production request for `/design`
 *   falls through to the ordinary not-found page. The guide's marker is in a
 *   header of the stylesheet route, so `scripts/verifyNoTestSeam.mjs` sees it
 *   in a production build.
 */
export const registerDesignGuide: RegisterRoutes = (app, kit) => {
  app.get(DESIGN_GUIDE_PATH, () =>
    kit.page((nonce) => (
      <DesignDocument nonce={nonce} assets={kit.assetsFor("design")} />
    )),
  );
  app.all(DESIGN_GUIDE_PATH, kit.notAllowed);

  app.get(DESIGN_TWO_MAPS_PATH, (c) =>
    kit.page((nonce) => (
      <TwoMapsDocument
        nonce={nonce}
        assets={kit.assetsFor("design")}
        unlabelled={new URL(c.req.url).searchParams.has(UNLABELLED_QUERY)}
      />
    )),
  );
  app.all(DESIGN_TWO_MAPS_PATH, kit.notAllowed);

  app.get(DESIGN_HOST_THEME_PATH, (c) => {
    const name = c.req.param("name");
    const theme = Object.hasOwn(HOST_THEMES, name)
      ? HOST_THEMES[name]
      : undefined;
    if (theme === undefined) {
      return new Response("Not found", { status: NOT_FOUND });
    }
    const result = createThemeStylesheet(theme.override, {
      scope: theme.scope,
    });
    if (!result.ok) {
      return new Response("The theme was refused", { status: SERVER_ERROR });
    }
    return new Response(result.css, {
      headers: {
        "Content-Type": "text/css; charset=utf-8",
        "Cache-Control": "no-store",
        "X-Mapcairn-Design-Guide": DESIGN_GUIDE_MARKER,
      },
    });
  });
  app.all(DESIGN_HOST_THEME_PATH, kit.notAllowed);
};
