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
 * Whether the tour card has to give way: the bottom row (lifted above the
 * sheet or a toolbar) comes up to it, or a bottom-centre slot it shares width
 * with does.
 */
function isTourCrowded(
  m: Measurements | null,
  lifts: BottomLifts,
  centreTop: number | null,
): boolean {
  if (m === null || m.tourBottom === null) {
    return false;
  }
  const centreEdge =
    m.centreSharesTour && centreTop !== null
      ? centreTop
      : Number.POSITIVE_INFINITY;
  return (
    m.tourBottom + CHROME_GAP_PX > Math.min(liftedRowTop(m, lifts), centreEdge)
  );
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

/**
 * How far the map key is lifted for the key's placement: with the bottom-start
 * slot, and further where the key, which can be wider than the readout,
 * shares width with the bottom-centre slot and has to clear its top.
 */
function mapKeyLiftAbove(
  m: Measurements | null,
  lifts: BottomLifts,
  centreTop: number | null,
): number {
  return m?.centreSharesKey && centreTop !== null
    ? Math.min(lifts.start, centreTop - m.bottomRowTop)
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

/**
 * Vertical room between the end stack and the bottom row, once each bottom
 * slot has been lifted. The end stack stops a gap above that row, and the
 * credits popover, which grows up from bottom-end and rises over the whole row
 * (`bottomEndRiseAt` is how much higher than the bottom-end slot the row is),
 * stops a gap below the end stack. Placed beside the end stack instead, the
 * popover may rise to a gap below the top-start slot.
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
  };
}

/**
 * The end stack's room with the bottom-centre slot's status messages taken
 * out, which is what it judges its zoom group by. `liftsAt` gives the lifts of
 * the bottom slots for a slot whose top is at the given place (null for none).
 */
function zoomRoomHeight(
  m: Measurements,
  centreTop: number | null,
  liftsAt: (top: number | null) => BottomLifts,
): number {
  return verticalRoom(m, liftsAt(centreTopWithoutStatus(m, centreTop)))
    .endStackMaxHeight;
}

/** Where the bottom-centre slot's top would be without its status messages: null when they are all it holds. */
function centreTopWithoutStatus(
  m: Measurements,
  centreTop: number | null,
): number | null {
  if (centreTop === null || m.statusHeight === 0) {
    return centreTop;
  }
  if (m.onlyStatus) {
    return null;
  }
  return centreTop + m.statusHeight;
}

/** Places the key from a complete measurement, when one exists. */
function mapKeyPlacementAt(
  measurements: Measurements | null,
  lift: number,
  tourBottom: number | null,
): ReturnType<typeof placeMapKey> {
  return measurements ? placeMapKey(measurements, lift, tourBottom) : null;
}

/** The tour edge that competes with the key, when the tour is shown. */
function keyTourBottom(
  hidden: boolean,
  measurements: Measurements | null,
): number | null {
  return hidden ? null : (measurements?.tourBottom ?? null);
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
  /** Whether the sheet is modal, which hides the tour card. */
  readonly modal: boolean;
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
  /** The top of the bottom-centre slot where it rests, with its lift, or null while it is empty. */
  readonly centreTop: number | null;
  /** The vertical rooms, or null before the first measurement. */
  readonly room: ReturnType<typeof verticalRoom> | null;
  /** The room the end stack judges its zoom group by, or null before the first measurement. */
  readonly endStackZoomHeight: number | null;
  readonly tourCrowded: boolean;
  readonly tourHidden: boolean;
  /** The tour edge the map key is placed against, or null while the tour is hidden. */
  readonly keyTourEdge: number | null;
  readonly mapKeyCrowded: boolean;
  /** Whether the bar under the search pill gives way to the bottom row. */
  readonly barCrowded: boolean;
}

/**
 * Works out everything the chrome decides from a measurement: the layout, the
 * lifts of the bottom slots, the rooms and whether the tour card or the map key
 * gives way. A pure function, so the session that calls it holds no rule.
 */
export function settleChrome(inputs: SettleInputs): ChromeSettled {
  const { measurements, sheetTop, sheetDetent, panelEdge, modal } = inputs;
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
  const centreTop =
    measurements?.bottomCentreTop == null
      ? null
      : measurements.bottomCentreTop + sheetOnly.bottomStartTranslateY;
  // A toolbar lifts only the slots it shares width with.
  const bottomAbove = (
    sharesWidthWithCentre: boolean | undefined,
    obstructionTop: number | null,
  ) =>
    computeBottomSlotLayout({
      layout,
      viewportWidth: width,
      viewportHeight: height,
      sheetTopEdge: sheetTop,
      sheetDetent,
      panelRightEdge: panelEdge,
      measureToolbarTop: sharesWidthWithCentre ? obstructionTop : null,
      inset,
    });
  const startLayout = bottomAbove(measurements?.centreSharesStart, centreTop);
  const endLayout = bottomAbove(measurements?.centreSharesEnd, centreTop);
  const lifts: BottomLifts = {
    start: startLayout.bottomStartTranslateY,
    end: endLayout.bottomEndTranslateY,
  };
  const keyLift = mapKeyLiftAbove(measurements, lifts, centreTop);
  const room = measurements ? verticalRoom(measurements, lifts) : null;
  // The same room with the slot's status messages taken out, which is what the
  // end stack judges its zoom group by: a message shortens the stack for as
  // long as it shows, and must not decide whether the group does.
  const endStackZoomHeight = measurements
    ? zoomRoomHeight(measurements, centreTop, (top) => ({
        start: bottomAbove(measurements.centreSharesStart, top)
          .bottomStartTranslateY,
        end: bottomAbove(measurements.centreSharesEnd, top).bottomEndTranslateY,
      }))
    : null;
  // The tour card does not shrink or scroll, so when the bottom row (lifted
  // above the sheet or a toolbar) comes up to it, it gives way, as it does at
  // the full detent, and returns when there is room. Only vertical edges are
  // compared: in the panel layout the row can sit beside the card, so the card
  // may hide where it would have fitted, which is accepted for the simpler rule.
  const tourCrowded = isTourCrowded(measurements, lifts, centreTop);
  const tourHidden = modal || tourCrowded;
  const keyTourEdge = keyTourBottom(tourHidden, measurements);
  // The map key gives way to the tour card, which is there for a first visit
  // and is shown first, and hides when the room under the search pill is too
  // small for its chip.
  const withBar = mapKeyPlacementAt(measurements, keyLift, keyTourEdge);
  // The bar never gives way to the map key: the key gives way to the bar. The
  // bar yields only while the bottom row comes up to it, and the key then takes
  // the room it was using.
  const withoutBar = mapKeyPlacementAt(
    measurements && {
      ...measurements,
      topStartBottom: measurements.searchBottom,
    },
    keyLift,
    keyTourEdge,
  );
  const barCrowded = isBarCrowded(measurements, lifts);
  const placement = barCrowded ? withoutBar : withBar;
  const mapKeyCrowded = isMapKeyCrowded(placement);
  return {
    layout,
    width,
    height,
    hideBottom: startLayout.hideBottomSlots,
    bottomLift: sheetOnly.bottomStartTranslateY,
    startShiftX: startLayout.bottomStartTranslateX,
    lifts,
    centreTop,
    room,
    endStackZoomHeight,
    tourCrowded,
    tourHidden,
    keyTourEdge,
    mapKeyCrowded,
    barCrowded,
  };
}
