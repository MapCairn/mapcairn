// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import {
  DESIGN_GUIDE_PATH,
  DESIGN_HOST_THEME_PATH,
  DESIGN_TWO_MAPS_PATH,
  isDesignGuideEnabled,
} from "../designGuidePaths";

/**
 * The pages and resources React Router still serves, as paths with a leading
 * slash. A route moves to the Worker by registering it there, removing it from
 * this list and deleting its route module; `routes.test.ts` fails when this
 * list and the route table differ, so neither can name a path the other does
 * not. Anything not named here, and not served by the Worker itself, is not
 * found.
 */
const REACT_ROUTER_PAGES: readonly string[] = ["/", "/map", "/log-error"];

/** The style guide's paths, served only by a development or e2e build. */
const DESIGN_GUIDE_PAGES: readonly string[] = [
  DESIGN_GUIDE_PATH,
  DESIGN_TWO_MAPS_PATH,
  DESIGN_HOST_THEME_PATH,
].map((path) => `/${path}`);

/** The address of React Router's data request for a page: `/_root.data` for the index, else the path and `.data`. */
function dataPath(page: string): string {
  return page === "/" ? "/_root.data" : `${page}.data`;
}

/** The address React Router's route discovery asks. */
const MANIFEST_PATH = "/__manifest";

/**
 * Every path to hand to React Router for a build in `mode`: the pages and
 * resources it serves, the data request of each, and its route manifest. The
 * style guide's pages are included in a development or e2e build only.
 */
export function reactRouterPaths(mode: string | undefined): string[] {
  const pages = [
    ...REACT_ROUTER_PAGES,
    ...(isDesignGuideEnabled(mode) ? DESIGN_GUIDE_PAGES : []),
  ];
  return [...pages, ...pages.map(dataPath), MANIFEST_PATH];
}
