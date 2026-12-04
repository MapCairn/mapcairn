// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors

/*
 * The style guide's paths and the modes that serve it. Plain constants, so both
 * the route table (`designGuideRoutes.ts`, loaded by React Router's config
 * loader) and the Worker's router read one list.
 */

/** The path of the living style guide, served at `/design`. */
export const DESIGN_GUIDE_PATH = "design";

/**
 * The path of the stylesheets the style guide serves for its host themes,
 * which the browser tests link in to prove a generated theme under the policy.
 */
export const DESIGN_HOST_THEME_PATH = "design/host-theme/:name";

/** The path of the page with two maps on it, for the tests of what several maps expose to a screen reader. */
export const DESIGN_TWO_MAPS_PATH = "design/two-maps";

/**
 * The build modes that serve the style guide: the Vite dev server and the
 * `--mode e2e` build the browser tests run against.
 */
const DESIGN_GUIDE_MODES: ReadonlySet<string> = new Set(["development", "e2e"]);

/**
 * Whether a build mode serves the style guide. It is an allowlist, so a
 * production build, an unknown mode or a missing one never gets the page.
 */
export function isDesignGuideEnabled(mode: string | undefined): boolean {
  return mode !== undefined && DESIGN_GUIDE_MODES.has(mode);
}
