// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors

/**
 * The pure parts of the Storybook accessibility check (`pnpm run
 * storybook:a11y`, run by `storybookA11yRun.mjs`): which stories to open, which
 * to leave out, the address of each variant and the report lines. The
 * browser work is in the runner, so these stay testable without one.
 */

/** The index format the check reads: the entries of `index.json` under `v: 5`. */
const INDEX_VERSION = 5;

/**
 * The toolbar values each story is opened with. The dark theme at 200 percent
 * text is the case most likely to break contrast and reflow; the light theme
 * is the default. The values are the `globals` the preview reads from the
 * address (`packages/map/stories/support.ts`).
 *
 * @type {ReadonlyArray<{ readonly name: string, readonly globals: string }>}
 */
export const VARIANTS = [
  { name: "light", globals: "theme:light" },
  { name: "dark", globals: "theme:dark" },
  { name: "dark 200%", globals: "theme:dark;textSize:200" },
];

/**
 * The ids of the stories in a built Storybook's index, in index order. Docs
 * pages are left out: the check reads stories, and a docs page draws its
 * stories again in frames.
 *
 * @param {unknown} index The parsed `index.json`.
 * @returns {string[]}
 * @throws When the file is not a version 5 index, or lists no story, so a
 *   change of format cannot make the check pass by looking at nothing.
 */
export function storyIds(index) {
  const entries =
    /** @type {{ v?: number, entries?: Record<string, { type: string, id: string }> }} */ (
      index
    );
  if (entries.v !== INDEX_VERSION || entries.entries === undefined) {
    throw new Error(
      `The Storybook index is not a version ${INDEX_VERSION} index.`,
    );
  }
  const ids = Object.values(entries.entries)
    .filter((entry) => entry.type === "story")
    .map((entry) => entry.id);
  if (ids.length === 0) {
    throw new Error("The Storybook index lists no stories.");
  }
  return ids;
}

/**
 * Whether a story's own parameters leave it out of the check: the accessibility
 * panel's setting is `"todo"` (a finding the workbench cannot decide, named
 * where the story is written, `knownA11yIssue` in `stories/scenario.ts`) or
 * `"off"`. Any other value, or none, means a violation fails it.
 *
 * @param {{ a11y?: { test?: string } } | undefined} parameters
 * @returns {boolean}
 */
export function isExempt(parameters) {
  const mode = parameters?.a11y?.test;
  return mode === "todo" || mode === "off";
}

/**
 * The address of a story's frame at a variant.
 *
 * @param {string} origin The server's origin, without a trailing slash.
 * @param {string} id The story id.
 * @param {{ readonly globals: string }} variant
 * @returns {string}
 */
export function variantUrl(origin, id, variant) {
  return `${origin}/iframe.html?id=${id}&viewMode=story&globals=${variant.globals}`;
}

/**
 * One line for each node of each violation: the story, the variant, the rule,
 * its impact, the node's selector and axe's explanation.
 *
 * @param {string} id The story id.
 * @param {string} variant The variant's name.
 * @param {ReadonlyArray<{ id: string, impact?: string | null, nodes: ReadonlyArray<{ target: ReadonlyArray<unknown>, failureSummary?: string }> }>} violations
 * @returns {string[]}
 */
export function violationLines(id, variant, violations) {
  return violations.flatMap((violation) =>
    violation.nodes.map((node) => {
      const head = `${id} [${variant}] ${violation.id} (${violation.impact}): ${node.target.join(" ")}`;
      const why = node.failureSummary?.replace(/\s+/g, " ");
      return why === undefined ? head : `${head} :: ${why}`;
    }),
  );
}
