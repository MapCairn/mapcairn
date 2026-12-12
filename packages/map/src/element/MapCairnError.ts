// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors

/**
 * Why a call that draws or changes a map, or an element's definition, could not
 * work:
 *
 * - `server`: it ran where there is no document.
 * - `element-in-use`: the element already holds a map.
 * - `invalid-option`: an option or an argument is not usable.
 * - `layers-unavailable`: the function given as `layers` failed to load them.
 * - `destroyed`: the map was destroyed before it was ready.
 *
 * More kinds may be added in a minor release, so a reader treats a kind it
 * does not know as a map that could not be drawn.
 */
export type MapCairnErrorKind =
  | "server"
  | "element-in-use"
  | "invalid-option"
  | "layers-unavailable"
  | "destroyed";

/**
 * What drawing a map, its handle and an element's definition throw for a call
 * that cannot work. The message says what to do about it.
 */
export class MapCairnError extends Error {
  /** Which kind of failure it was. */
  readonly kind: MapCairnErrorKind;

  constructor(kind: MapCairnErrorKind, message: string) {
    super(message);
    this.name = "MapCairnError";
    this.kind = kind;
  }
}
