// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import {
  type ChromeLayout,
  chooseLayout,
  computeBottomSlotLayout,
  computeEndStackMaxHeight,
  type SheetDetent,
} from "@mapcairn/core";
import { CHROME_GAP_PX, CHROME_INSET_PX } from "../chromeSpacing";
import type { Measurements } from "./chromeMeasure";
import { isMapKeyCrowded, placeMapKey } from "./mapKeyPlacement";

/** How far each bottom slot is lifted (zero or negative), sheet and toolbar together. */
export interface BottomLifts {
  readonly start: number;
  readonly end: number;
}

/**
 * The top of the bottom row once each slot has been lifted by its own lift:
 * the highest of the slots that show.
 */
function liftedRowTop(m: Measurements, lifts: BottomLifts): number {
  const tops = [
    m.bottomStartTop === null ? null : m.bottomStartTop + lifts.start,
    m.bottomEndTop === null ? null : m.bottomEndTop + lifts.end,
  ].filter((top): top is number => top !== null);
  return tops.length > 0
    ? Math.min(...tops)
    : m.bottomRowTop + Math.min(lifts.start, lifts.end);
}

/**
 * Whether the bar under the search pill has to give way: the bottom row (lifted
 * above the sheet or a toolbar) comes up to it, as when the search results are
 * open on a short screen. The bar keeps its box while it is out of the way, so
 * the measurement that decides this does not change with the decision.
 */
function isBarCrowded(m: Measurements | null, lifts: BottomLifts): boolean {
  if (m === null || m.barBottom === null) {
    return false;
  }
  return m.barBottom + CHROME_GAP_PX > liftedRowTop(m, lifts);
}

/** The height of one control, in rem: the 48 px `size.control` token at the default text size. */
const CONTROL_REM = 3;

/**
 * Whether the end stack gives way: a surface that lifts the bottom row (a
 * sheet or a toolbar) leaves the room the stack has (without the status
 * messages, which never decide it) less than one control, so
 * none could be shown whole and the stack's own cue would cover part of it. It
 * comes back with the surface. With nothing lifting the row the stack scrolls
 * instead, so every control stays reachable. The stack keeps its box while it
 * is out of the way, so the measurement that decides this does not change with
 * the decision.
 */
function isEndStackCrowded(
  m: Measurements | null,
  isLifted: boolean,
  room: number | null,
): boolean {
  if (m === null || !isLifted || room === null) {
    return false;
  }
  return room < CONTROL_REM * m.remPx;
}

/** Whether a sheet is open in the sheet layout, or a toolbar lifts a bottom slot. */
function isBottomRowLifted(
  sheetDetent: SheetDetent | null,
  lifts: BottomLifts,
): boolean {
  return sheetDetent !== null || lifts.start < 0 || lifts.end < 0;
}

/**
 * How far the map key is lifted for the key's placement: with the bottom-start
 * slot, and further where the key, which can be wider than the readout,
 * shares width with the bottom-center slot and has to clear its top.
 */
function mapKeyLiftAbove(
  m: Measurements | null,
  lifts: BottomLifts,
  centerTop: number | null,
): number {
  return m?.centerSharesKey && centerTop !== null
    ? Math.min(lifts.start, centerTop - m.bottomRowTop)
    : lifts.start;
}

/**
 * How much higher than the bottom-end slot the bottom row reaches, once each
 * bottom slot has been lifted: the credits popover rises by this much.
 */
export function bottomEndRiseAt(m: Measurements, lifts: BottomLifts): number {
  if (m.bottomStartTop === null || m.bottomEndTop === null) {
    return 0;
  }
  return Math.max(
    0,
    m.bottomEndTop + lifts.end - (m.bottomStartTop + lifts.start),
  );
}

/** The lower edge of the search pill and, while it is not giving way to the bottom row, the bar under it. */
function topStartReach(m: Measurements, lifts: BottomLifts): number {
  if (m.barBottom === null || isBarCrowded(m, lifts)) {
    return m.searchBottom;
  }
  return Math.max(m.searchBottom, m.barBottom);
}

/**
 * Vertical room between the end stack and the bottom row, once each bottom
 * slot has been lifted. The end stack stops a gap above that row, and the
 * credits popover, which grows up from bottom-end and rises over the whole row
 * (`bottomEndRiseAt` is how much higher than the bottom-end slot the row is),
 * stops a gap below the end stack. Placed beside the end stack instead, the
 * popover may rise to a gap below the top-start slot, or, where it reaches
 * over the bar under the search pill, to a gap below that bar.
 */
function verticalRoom(m: Measurements, lifts: BottomLifts) {
  const rowTop = liftedRowTop(m, lifts);
  return {
    // Whole pixels, rounded down: the row's top can be a fraction of a pixel,
    // and a scroll container of fractional height leaves its last control a
    // fraction of a pixel short of in view when scrolled to the end.
    endStackMaxHeight: Math.floor(
      computeEndStackMaxHeight({
        viewportHeight: m.height,
        topOffset: m.endStackTop,
        bottomReserved: m.height - rowTop + CHROME_GAP_PX - CHROME_INSET_PX,
        inset: CHROME_INSET_PX,
      }),
    ),
    bottomEndRoom: Math.max(0, rowTop - CHROME_GAP_PX - m.endStackBottom),
    bottomEndBesideRoom: Math.max(0, rowTop - CHROME_GAP_PX - m.searchBottom),
    bottomEndBesideBarRoom: Math.max(
      0,
      rowTop - CHROME_GAP_PX - topStartReach(m, lifts),
    ),
  };
}

/** Where the bottom-center slot's top would be without its status messages: null when they are all it holds. */
function centerTopWithoutStatus(
  m: Measurements,
  centerTop: number | null,
): number | null {
  if (centerTop === null || m.statusHeight === 0) {
    return centerTop;
  }
  if (m.onlyStatus) {
    return null;
  }
  return centerTop + m.statusHeight;
}

/** Places the key from a complete measurement, when one exists. */
function mapKeyPlacementAt(
  measurements: Measurements | null,
  lift: number,
): ReturnType<typeof placeMapKey> {
  return measurements ? placeMapKey(measurements, lift) : null;
}

/** What {@link settleChrome} works from. */
export interface SettleInputs {
  /** The last measurement, or null before the first one. */
  readonly measurements: Measurements | null;
  /** The sheet's top edge, or null while it is closed. */
  readonly sheetTop: number | null;
  /** The sheet's detent while it is open in the sheet layout. */
  readonly sheetDetent: SheetDetent | null;
  /** The side panel's far edge while it is open in the panel layout. */
  readonly panelEdge: number | null;
}

/** What the chrome has settled on from its measurement and what the surfaces published. */
export interface ChromeSettled {
  readonly layout: ChromeLayout;
  readonly width: number;
  readonly height: number;
  /** Whether the bottom slots hide, at the full detent. */
  readonly hideBottom: boolean;
  /** The lift of the bottom slots from the sheet alone (zero or negative). */
  readonly bottomLift: number;
  /** The sideways shift of the bottom-start slot. */
  readonly startShiftX: number;
  /** How far each bottom slot is lifted, sheet and toolbar together. */
  readonly lifts: BottomLifts;
  /** The top of the bottom-center slot where it rests, with its lift, or null while it is empty. */
  readonly centerTop: number | null;
  /** The vertical rooms, or null before the first measurement. */
  readonly room: ReturnType<typeof verticalRoom> | null;
  /** The room the end stack judges its zoom group by, or null before the first measurement. */
  readonly endStackZoomHeight: number | null;
  readonly mapKeyCrowded: boolean;
  /** Whether the end stack gives way to a sheet or toolbar, which leaves it less room than one control. */
  readonly endStackCrowded: boolean;
  /** Whether the bar under the search pill gives way to the bottom row. */
  readonly barCrowded: boolean;
}

/**
 * Works out everything the chrome decides from a measurement: the layout, the
 * lifts of the bottom slots, the rooms and whether the bar or the map key
 * gives way. A pure function, so the session that calls it holds no rule.
 */
export function settleChrome(inputs: SettleInputs): ChromeSettled {
  const { measurements, sheetTop, sheetDetent, panelEdge } = inputs;
  const width = measurements?.width ?? 0;
  const height = measurements?.height ?? 0;
  const layout: ChromeLayout = measurements
    ? chooseLayout({ width, height })
    : "sheet";
  // Where the bottom row rests above the bottom edge.
  const inset = measurements?.bottomInset ?? CHROME_INSET_PX;
  const sheetOnly = computeBottomSlotLayout({
    layout,
    viewportWidth: width,
    viewportHeight: height,
    sheetTopEdge: sheetTop,
    sheetDetent,
    panelRightEdge: panelEdge,
    measureToolbarTop: null,
    inset,
  });
  const centerTop =
    measurements?.bottomCenterTop == null
      ? null
      : measurements.bottomCenterTop + sheetOnly.bottomStartTranslateY;
  // A toolbar lifts only the slots it shares width with.
  const bottomAbove = (
    sharesWidthWithCenter: boolean | undefined,
    obstructionTop: number | null,
  ) =>
    computeBottomSlotLayout({
      layout,
      viewportWidth: width,
      viewportHeight: height,
      sheetTopEdge: sheetTop,
      sheetDetent,
      panelRightEdge: panelEdge,
      measureToolbarTop: sharesWidthWithCenter ? obstructionTop : null,
      inset,
    });
  /** How far each bottom slot is lifted for a slot whose top is at the given place. */
  const liftsAt = (top: number | null): BottomLifts => ({
    start: bottomAbove(measurements?.centerSharesStart, top)
      .bottomStartTranslateY,
    end: bottomAbove(measurements?.centerSharesEnd, top).bottomEndTranslateY,
  });
  const startLayout = bottomAbove(measurements?.centerSharesStart, centerTop);
  const lifts = liftsAt(centerTop);
  const keyLift = mapKeyLiftAbove(measurements, lifts, centerTop);
  const room = measurements ? verticalRoom(measurements, lifts) : null;
  // The lifts and the room with the slot's status messages taken out, which is
  // what the end stack judges its zoom group, and whether it gives way, by: a
  // message shortens the stack for as long as it shows, and must decide
  // neither (a stack made inert under a message would take focus with it).
  const quietLifts = measurements
    ? liftsAt(centerTopWithoutStatus(measurements, centerTop))
    : lifts;
  const endStackZoomHeight = measurements
    ? verticalRoom(measurements, quietLifts).endStackMaxHeight
    : null;
  // The map key hides when the room under the search pill is too small for
  // its chip.
  const withBar = mapKeyPlacementAt(measurements, keyLift);
  // The bar never gives way to the map key: the key gives way to the bar. The
  // bar yields only while the bottom row comes up to it, and the key then takes
  // the room it was using.
  const withoutBar = mapKeyPlacementAt(
    measurements && {
      ...measurements,
      topStartBottom: measurements.searchBottom,
    },
    keyLift,
  );
  const barCrowded = isBarCrowded(measurements, lifts);
  const placement = barCrowded ? withoutBar : withBar;
  const mapKeyCrowded = isMapKeyCrowded(placement);
  const endStackCrowded = isEndStackCrowded(
    measurements,
    isBottomRowLifted(layout === "sheet" ? sheetDetent : null, quietLifts),
    endStackZoomHeight,
  );
  return {
    layout,
    width,
    height,
    hideBottom: startLayout.hideBottomSlots,
    bottomLift: sheetOnly.bottomStartTranslateY,
    startShiftX: startLayout.bottomStartTranslateX,
    lifts,
    centerTop,
    room,
    endStackZoomHeight,
    mapKeyCrowded,
    endStackCrowded,
    barCrowded,
  };
}
