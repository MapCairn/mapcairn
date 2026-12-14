// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { CHROME_GAP_PX, ROOT_FONT_SIZE_PX } from "../chromeSpacing";
import { chromeVars } from "./chromeVars";

/**
 * The least room, in CSS pixels, the map key needs to show: its minimised
 * chip, a 44 px target inside the panel's 1 px border, rounded up to the 48 px
 * control size. With less, the key's slot gives way.
 */
const MAP_KEY_MIN_ROOM_PX = 48;

/**
 * The most of the map, above the bottom row, the open key may take: half, so
 * a phone with many layers on keeps most of the map in view and the blocks
 * scroll inside the key instead.
 */
const MAP_KEY_MAX_SHARE = 0.5;

/**
 * What one single-line row of the open key adds to its header, in rem so it
 * grows with the text: a glyph beside a line of `type.small` text and the gap
 * under it, which measures 2.28rem, rounded up.
 */
const MAP_KEY_ROW_REM = 2.5;

/** The edges the map key is placed from, in px from the chrome container's top. */
export interface MapKeyMeasurements {
  /** Bottom edge of the key's slot before any shift, or null while it has no size. */
  readonly mapKeyBottom: number | null;
  /** Top of the bottom row before any lift. */
  readonly bottomRowTop: number;
  /** Bottom edge of the search pill's slot. */
  readonly topStartBottom: number;
  /** The size of 1rem in CSS pixels, which is the text size the person chose. */
  readonly remPx: number;
  /** Whether the key is minimised to its chip, which needs no row. */
  readonly mapKeyMinimised: boolean;
  /** How far a toolbar raises the key, zero or negative; CSS adds it to the height this works out. */
  readonly mapKeyRaise: number;
}

/** What {@link placeMapKey} works out. */
export interface MapKeyPlacement {
  /** The room between the key's top and bottom edges. */
  readonly room: number;
  /** How tall the key may be before its raise, in px: the room, held to half the map above the raised bottom row but never below the least room. */
  readonly height: number;
  /** The room, in px, under which the key gives way. */
  readonly leastRoom: number;
  /** How far its resting place must move, negative is up, to put its bottom edge there. */
  readonly shift: number;
}

/**
 * The room the key needs. Its chip, and its header, are a fixed 44 px target in
 * a 1 px border (the 48 px floor). Once the text is larger than the default,
 * the open key also needs one row, in rem, to be worth showing: with less it
 * gives way, and its entries stay in the Layers section's "Key for ..." lists.
 * At the default size or smaller, and while minimised, the floor alone applies.
 */
function leastRoomFor(m: MapKeyMeasurements): number {
  if (m.mapKeyMinimised || m.remPx <= ROOT_FONT_SIZE_PX) {
    return MAP_KEY_MIN_ROOM_PX;
  }
  return MAP_KEY_MIN_ROOM_PX + MAP_KEY_ROW_REM * m.remPx;
}

/**
 * Where the map key sits and how tall it may be. Its bottom edge rides a gap
 * above the bottom row once that row has been lifted by `lift` (zero or
 * negative); its top stays a gap below the search pill. Null while the key has
 * no size.
 *
 * @remarks The shift is measured from where the grid rests the key, not
 *   taken from the bottom row's lift, because a taller bottom row (a toolbar)
 *   has already moved the resting place.
 */
export function placeMapKey(
  m: MapKeyMeasurements,
  lift: number,
): MapKeyPlacement | null {
  if (m.mapKeyBottom === null) {
    return null;
  }
  const bottomEdge = m.bottomRowTop + lift - CHROME_GAP_PX;
  const topEdge = m.topStartBottom + CHROME_GAP_PX;
  const room = Math.max(0, bottomEdge - topEdge);
  const leastRoom = leastRoomFor(m);
  return {
    room,
    height: Math.min(
      room,
      // The share is of the map above the row once the toolbar has raised it,
      // and CSS adds the raise to what is written, so it is taken off here.
      Math.max(
        leastRoom,
        (m.bottomRowTop + m.mapKeyRaise) * MAP_KEY_MAX_SHARE,
      ) - m.mapKeyRaise,
    ),
    leastRoom,
    shift: bottomEdge - m.mapKeyBottom,
  };
}

/** Applies a key placement in the same frame as a chrome measurement. */
export function applyMapKeyPlacement(
  root: HTMLElement,
  placement: MapKeyPlacement | null,
): void {
  if (!placement) {
    return;
  }
  // A key that has given way keeps the height of its chip, so its slot
  // still measures and it can come back when the room does.
  const cap = Math.max(MAP_KEY_MIN_ROOM_PX, placement.height);
  root.style.setProperty(chromeVars.mapKeyRoom, `${cap}px`);
  root.style.setProperty(chromeVars.mapKeyLift, `${placement.shift}px`);
}

/** Whether a placement leaves too little room for the key's header and a row. */
export function isMapKeyCrowded(placement: MapKeyPlacement | null): boolean {
  return placement !== null && placement.room < placement.leastRoom;
}
