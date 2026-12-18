// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
/**
 * Reads the persona names from `docs/guides/personas.md`, for the checks that
 * hold other files to them (`roadmap-check.mjs` and the personas lint test).
 */

/** The first section after the personas; every `## ` heading before it names one. */
const FIRST_CLOSING_SECTION = "Who MapCairn is not for";

/**
 * The persona names: the `## ` headings before "Who MapCairn is not for".
 *
 * @param {string} markdown The text of `docs/guides/personas.md`.
 * @returns {string[]} The names in order, or none when the closing section is missing, so a malformed file names no persona rather than every section.
 */
export function personaNames(markdown) {
  const headings = [...markdown.matchAll(/^## (.+)$/gm)].map((match) =>
    (match[1] ?? "").trim(),
  );
  const end = headings.indexOf(FIRST_CLOSING_SECTION);
  return end === -1 ? [] : headings.slice(0, end);
}
