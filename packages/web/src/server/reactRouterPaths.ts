// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
/**
 * The pages and resources React Router still serves, as paths with a leading
 * slash: none, now that every page is rendered by the Worker. A route that
 * returns registers here and in `routes.ts`; `routes.test.ts` fails when this
 * list and the route table differ. Anything not named here, and not served by
 * the Worker itself, is not found.
 */
const REACT_ROUTER_PAGES: readonly string[] = [];

/** The address of React Router's data request for a page: its path and `.data`. */
function dataPath(page: string): string {
  return `${page}.data`;
}

/** The address React Router's route discovery asks. */
const MANIFEST_PATH = "/__manifest";

/**
 * Every path to hand to React Router: the pages and resources it serves, the
 * data request of each, and its route manifest.
 */
export function reactRouterPaths(): string[] {
  return [
    ...REACT_ROUTER_PAGES,
    ...REACT_ROUTER_PAGES.map(dataPath),
    MANIFEST_PATH,
  ];
}
