// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors

/** How many maps this copy of the module has mounted. */
let mounts = 0;

/** The length of the random part of a prefix, in base-36 digits. */
const SUFFIX_LENGTH = 6;

/**
 * A prefix for the ids React makes in one map's root, so two maps on a page
 * never share an id, even when the page loads a second copy of this module or
 * has React of its own.
 */
export function nextIdentifierPrefix(): string {
  mounts += 1;
  const suffix = Math.random()
    .toString(36)
    .slice(2, 2 + SUFFIX_LENGTH);
  return `mc${mounts}${suffix}-`;
}

/** The ids the parts of one map's chrome name each other by. */
export interface ChromeIds {
  /** The sheet or panel the end stack's buttons control. */
  readonly sheet: string;
  /** The sheet's own parts are named from this. */
  readonly sheetParts: string;
  /** The credits region the attribution button controls. */
  readonly credits: string;
  /** The map key, which names its heading and body, and its hatch patterns. */
  readonly key: string;
}

/**
 * The ids of one map's chrome, all made from one `base` that is unique on the
 * page (the id React gives the map's chrome, which carries the map root's
 * prefix, `nextIdentifierPrefix`), so every id in a map shares that prefix and
 * two maps never share an id. The same `base` gives the same ids.
 */
export function chromeIdsOf(base: string): ChromeIds {
  return {
    sheet: `${base}-sheet`,
    sheetParts: `${base}-sheet-parts`,
    credits: `${base}-credits`,
    key: `${base}-key`,
  };
}
