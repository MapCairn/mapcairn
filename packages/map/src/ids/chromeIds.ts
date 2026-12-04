// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors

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
 * page (an id from the map's factory, `IdFactory.next`, which carries the
 * map's prefix), so every id in a map shares that prefix and two maps never
 * share an id. The same `base` gives the same ids.
 */
export function chromeIdsOf(base: string): ChromeIds {
  return {
    sheet: `${base}-sheet`,
    sheetParts: `${base}-sheet-parts`,
    credits: `${base}-credits`,
    key: `${base}-key`,
  };
}
