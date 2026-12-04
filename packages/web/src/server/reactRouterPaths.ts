// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
/** The address React Router's route discovery asks. */
const MANIFEST_PATH = "/__manifest";

/**
 * Every path to hand to React Router. The Worker renders every page, so the
 * route table is empty and only the router's route manifest is left. A route
 * that returns adds its path and its `.data` request here and in `routes.ts`;
 * `routes.test.ts` guards the table.
 */
export function reactRouterPaths(): string[] {
  return [MANIFEST_PATH];
}
