// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import {
  CHROME_GAP_PX,
  CHROME_INSET_PX,
  ROOT_FONT_SIZE_PX,
} from "../chromeSpacing";
import { type Span, sharesWidth } from "./sharesWidth";

/** Layout boxes read from the slots, in px from the container's top edge. */
export interface Measurements {
  readonly width: number;
  readonly height: number;
  /**
   * Distance from the container top to the bottom edge of what the side panel
   * must clear: the top-start slot, and the bar under it in the panel layout.
   */
  readonly topStartBottom: number;
  readonly endStackTop: number;
  readonly endStackBottom: number;
  readonly endStackWidth: number;
  /** Top of the bottom row (bottom-start and bottom-end) before any lift. */
  readonly bottomRowTop: number;
  /** Top of the bottom-start slot before any lift, or null while it is empty. */
  readonly bottomStartTop: number | null;
  /** Top of the bottom-end slot before any lift, or null while it is empty. */
  readonly bottomEndTop: number | null;
  /** Gap between the bottom row and the container's bottom edge (inset plus safe area). */
  readonly bottomInset: number;
  /** Top of the bottom-centre slot before any lift, or null while it is empty. */
  readonly bottomCentreTop: number | null;
  /**
   * Whether the bottom-centre slot shares width with the bottom-start slot
   * (as that slot will rest, once any side panel has moved it), so the slot
   * would cover it.
   */
  readonly centreSharesStart: boolean;
  /** Whether the bottom-centre slot shares width with the bottom-end slot. */
  readonly centreSharesEnd: boolean;
  /** Whether the bottom-centre slot shares width with the map key's slot. */
  readonly centreSharesKey: boolean;
  /**
   * How far the map key must rise to clear the bottom-centre slot: at least
   * the bottom-start slot's rise, and further where the key (wider than the
   * readout) shares width with the slot and the readout does not. Zero or
   * negative.
   */
  readonly mapKeyRaise: number;
  /**
   * How far the bottom-start slot must rise to clear the bottom-centre slot,
   * from the slot's own height: zero or negative, and zero while it is empty
   * or shares no width with the bottom-start slot.
   */
  readonly bottomStartRaise: number;
  /** The same for the bottom-end slot. */
  readonly bottomEndRaise: number;
  /**
   * How much further the open credits popover must rise, over the rise its
   * `transform` gives it, to clear the bottom-centre slot when it shares width
   * with that slot (the popover is wider than its button, so it can where the
   * button does not). Zero or positive, and zero while the popover is closed.
   */
  readonly popoverCentreRise: number;
  /** Bottom edge of the search pill's slot alone, without the bar under it. */
  readonly searchBottom: number;
  /** Bottom edge of the bar under the search pill in the panel layout, or null where it is not there. */
  readonly barBottom: number | null;
  /** Bottom edge of the map key's slot before any lift, or null while it is empty. */
  readonly mapKeyBottom: number | null;
  /** The size of 1rem in CSS pixels. */
  readonly remPx: number;
  /** Whether the map key in its slot is minimised to its chip. */
  readonly mapKeyMinimised: boolean;
  /**
   * How much of the bottom-centre slot's height its status messages take, each
   * counted from its top to the next child's top (or the slot's end), so the
   * gaps go with it. Zero when it holds none.
   */
  readonly statusHeight: number;
  /** Whether the bottom-centre slot holds nothing but status messages. */
  readonly onlyStatus: boolean;
}

/**
 * The box a child of a slot lays out as. A private element that draws a child
 * of the slot has `display: contents`, so it has no box or offset of its own
 * (a browser reports 0) and the box it draws is what sits in the slot.
 */
function placedBox(child: HTMLElement): HTMLElement {
  let placed = child;
  while (getComputedStyle(placed).display === "contents") {
    const drawn = placed.firstElementChild;
    if (!(drawn instanceof HTMLElement)) {
      break;
    }
    placed = drawn;
  }
  return placed;
}

/**
 * How tall the status messages (`data-status-message`) of a slot are, with the
 * space after each, and whether they are all the slot holds. A message a
 * private element draws is read from the box it draws.
 */
function statusOf(slot: HTMLElement | undefined): {
  readonly statusHeight: number;
  readonly onlyStatus: boolean;
} {
  const children = Array.from(slot?.children ?? []) as HTMLElement[];
  const placed = children.map(placedBox);
  const isStatus = (drawn: HTMLElement) =>
    drawn.hasAttribute("data-status-message");
  const statusHeight = placed.reduce((sum, drawn, index) => {
    if (!isStatus(drawn)) {
      return sum;
    }
    const next = placed[index + 1];
    const end = next ? next.offsetTop : (slot?.offsetHeight ?? 0);
    return sum + (end - drawn.offsetTop);
  }, 0);
  return {
    statusHeight,
    onlyStatus: placed.length > 0 && placed.every(isStatus),
  };
}

/** The slots the chrome measures, by their `data-chrome` name. */
export type SlotName =
  | "top-start"
  | "bar"
  | "map-key"
  | "end-stack"
  | "bottom-start"
  | "bottom-centre"
  | "bottom-end";

/** The most a layout height differs from its pixel-rounded one: its top and bottom each round by up to half a pixel. */
const ROUNDING_SLACK_PX = 1;

/** The layout box of a slot, as {@link box} reads it. */
type SlotBox = NonNullable<ReturnType<typeof box>>;

/** Layout box of a slot, ignoring transforms (which only lift or shift it). */
function box(slots: ReadonlyMap<SlotName, HTMLElement>, name: SlotName) {
  const element = slots.get(name);
  return element
    ? {
        top: element.offsetTop,
        left: element.offsetLeft,
        height: element.offsetHeight,
        width: element.offsetWidth,
      }
    : null;
}

/**
 * How far down the search slot reaches, from the top of the chrome: the bottom
 * of its box, or of the search results where they hang from the pill and take no
 * room (the sheet layout), whichever is lower.
 */
function searchReach(
  root: HTMLElement,
  slots: ReadonlyMap<SlotName, HTMLElement>,
  topStart: SlotBox | null,
): number {
  const slotBottom = topStart
    ? topStart.top + topStart.height
    : CHROME_INSET_PX;
  const results = slots
    .get("top-start")
    ?.querySelector<HTMLElement>(
      '[data-chrome="search-results"]:not([hidden])',
    );
  if (!results) {
    return slotBottom;
  }
  return Math.max(
    slotBottom,
    results.getBoundingClientRect().bottom - root.getBoundingClientRect().top,
  );
}

/**
 * Layout box of a slot that rests on the bottom edge, with its height as laid
 * out rather than rounded to a pixel (`offsetHeight` rounds it, and a slot's
 * top and bottom round on their own). The slot's bottom edge is the rounded
 * one, so its top is that less the exact height. Measuring the row this way
 * keeps what rides above it, such as the map key, a constant gap from it
 * while a toolbar's or a readout's height changes by a fraction of a pixel,
 * which a text size does. Only a correction for rounding: a height that is
 * more than a pixel from the rounded one is not the slot's layout height (a
 * page with no layout, or a transform that scales it), and the rounded box
 * stands.
 */
function bottomBox(slots: ReadonlyMap<SlotName, HTMLElement>, name: SlotName) {
  const rounded = box(slots, name);
  const exact = slots.get(name)?.getBoundingClientRect().height ?? 0;
  if (
    rounded === null ||
    Math.abs(exact - rounded.height) > ROUNDING_SLACK_PX
  ) {
    return rounded;
  }
  return {
    ...rounded,
    top: rounded.top + rounded.height - exact,
    height: exact,
  };
}

/**
 * Where the bottom-start and bottom-centre slots will rest across the page,
 * from their layout boxes and the sideways shift the side panel asks of the
 * bottom-start slot (the bottom-centre slot takes half of it). The shift is a
 * transform, so a layout box leaves it out; it is a distance along the
 * reading direction, which a right-to-left page reverses.
 */
function restingSpan(
  slot: { readonly left: number; readonly width: number },
  shift: number,
  rtl: boolean,
): Span {
  return { left: slot.left + (rtl ? -shift : shift), width: slot.width };
}

/**
 * How far the map key rises: with the readout where it does, and further
 * where the key shares width with the bottom-centre slot and has to clear its
 * top instead (the key's resting place is a gap above the bottom row's top).
 */
function mapKeyRaiseAbove(
  centre: { readonly top: number; readonly height: number } | null,
  sharesCentre: boolean,
  startRaise: number,
  rowTop: number,
): number {
  if (!sharesCentre || centre === null || centre.height === 0) {
    return startRaise;
  }
  return Math.min(startRaise, centre.top - rowTop);
}

/**
 * How much further the open credits popover must rise to clear the
 * bottom-centre slot, from where `transform` has put it (`popoverRiseNow`
 * reads that). The popover is read from its own box, so a placement beside the
 * end stack, which moves it sideways, is counted.
 */
function popoverRiseOverCentre(
  root: HTMLElement,
  slots: {
    readonly start: SlotBox | null;
    readonly end: SlotBox | null;
    readonly centre: SlotBox | null;
  },
  centreSpan: Span | null,
  raises: { readonly start: number; readonly end: number },
): number {
  // The chrome reads the credits popover through its `data-chrome` hook and its
  // `data-readout-clear` state, which is a coupling with `Attribution`: the
  // popover is the one floating element wider than its slot's box.
  const popover = root.querySelector<HTMLElement>(
    '[data-chrome="attribution-popover"]:not([hidden])',
  );
  const tops = {
    start: slots.start && slots.start.height > 0 ? slots.start.top : null,
    end: slots.end && slots.end.height > 0 ? slots.end.top : null,
    centre: slots.centre && slots.centre.height > 0 ? slots.centre.top : null,
  };
  if (!popover || tops.end === null || tops.centre === null) {
    return 0;
  }
  if (centreSpan === null) {
    return 0;
  }
  const rootBox = root.getBoundingClientRect();
  const popoverBox = popover.getBoundingClientRect();
  const popoverSpan = {
    left: popoverBox.left - rootBox.left,
    width: popoverBox.width,
  };
  if (!sharesWidth(centreSpan, popoverSpan, CHROME_GAP_PX)) {
    return 0;
  }
  // The rise its `transform` already gives it over a taller readout, from this
  // measurement (the same as `bottomEndRiseAt`).
  const rowRise =
    popover.dataset.readoutClear === "true" || tops.start === null
      ? 0
      : Math.max(0, tops.end + raises.end - (tops.start + raises.start));
  return Math.max(0, tops.end + raises.end - tops.centre - rowRise);
}

/**
 * What the bar takes from the rest of the chrome, from the layout the root
 * says it has: in the panel layout it sits under the search pill, so the side
 * panel starts below it (`clearedTo`); in the sheet layout it sits along the
 * bottom edge, so the room under the bottom row is its height and a gap
 * (`reservedBelow`). A bar with no height (hidden, or not drawn) takes nothing.
 */
function barTakes(
  root: HTMLElement,
  bar: SlotBox | null,
): {
  readonly clearedTo: number;
  readonly reservedBelow: number;
  readonly panelBottom: number | null;
} {
  if (bar === null || bar.height === 0) {
    return { clearedTo: 0, reservedBelow: 0, panelBottom: null };
  }
  if (root.dataset.layout === "panel") {
    const bottom = bar.top + bar.height;
    return { clearedTo: bottom, reservedBelow: 0, panelBottom: bottom };
  }
  return {
    clearedTo: 0,
    reservedBelow: bar.height + CHROME_GAP_PX,
    panelBottom: null,
  };
}

/**
 * Reads the container and the slots as they are laid out now.
 *
 * @param root The chrome container.
 * @param slots The slots that are on the page.
 * @param startShiftX The sideways shift the bottom-start slot is about to rest
 *   at, which tells whether a toolbar would cover it.
 */
export function measure(
  root: HTMLElement,
  slots: ReadonlyMap<SlotName, HTMLElement>,
  startShiftX: number,
): Measurements {
  const { width, height } = root.getBoundingClientRect();
  const topStart = box(slots, "top-start");
  const reach = searchReach(root, slots, topStart);
  const barTaken = barTakes(root, box(slots, "bar"));
  const endStack = box(slots, "end-stack");
  const bottomStart = bottomBox(slots, "bottom-start");
  const bottomEnd = bottomBox(slots, "bottom-end");
  const bottomCentre = bottomBox(slots, "bottom-centre");
  const mapKey = box(slots, "map-key");
  // The room a bar along the bottom edge takes is not the inset the bottom row
  // rests a gap above its toolbars by.
  const barReserved = barTaken.reservedBelow;
  const restingBottom = height - CHROME_INSET_PX - barReserved;
  const shown = [bottomStart, bottomEnd].filter(
    (slot): slot is NonNullable<typeof slot> =>
      slot !== null && slot.height > 0,
  );
  const rowBottom =
    shown.length > 0
      ? Math.max(...shown.map((slot) => slot.top + slot.height))
      : restingBottom;
  const bottomInset = Math.max(0, height - rowBottom - barReserved);
  const rowTop =
    shown.length > 0 ? Math.min(...shown.map((slot) => slot.top)) : rowBottom;
  const rtl = getComputedStyle(root).direction === "rtl";
  const centreSpan =
    bottomCentre && bottomCentre.height > 0
      ? restingSpan(bottomCentre, startShiftX / 2, rtl)
      : null;
  const sharesWithCentre = (slot: typeof bottomStart, shift: number) =>
    centreSpan !== null &&
    slot !== null &&
    slot.height > 0 &&
    sharesWidth(centreSpan, restingSpan(slot, shift, rtl), CHROME_GAP_PX);
  const centreSharesStart = sharesWithCentre(bottomStart, startShiftX);
  const centreSharesEnd = sharesWithCentre(bottomEnd, 0);
  const centreSharesKey = sharesWithCentre(mapKey, startShiftX);
  const raise = bottomCentre ? -(bottomCentre.height + bottomInset) : 0;
  return {
    width,
    height,
    searchBottom: reach,
    topStartBottom: Math.max(reach, barTaken.clearedTo),
    endStackTop: endStack?.top ?? CHROME_INSET_PX,
    endStackBottom: endStack ? endStack.top + endStack.height : CHROME_INSET_PX,
    endStackWidth: endStack?.width ?? 0,
    bottomRowTop: rowTop,
    bottomStartTop:
      bottomStart && bottomStart.height > 0 ? bottomStart.top : null,
    bottomEndTop: bottomEnd && bottomEnd.height > 0 ? bottomEnd.top : null,
    bottomInset,
    bottomCentreTop:
      bottomCentre && bottomCentre.height > 0 ? bottomCentre.top : null,
    centreSharesStart,
    centreSharesEnd,
    centreSharesKey,
    mapKeyRaise: mapKeyRaiseAbove(
      bottomCentre,
      centreSharesKey,
      centreSharesStart ? raise : 0,
      rowTop,
    ),
    bottomStartRaise: centreSharesStart ? raise : 0,
    bottomEndRaise: centreSharesEnd ? raise : 0,
    popoverCentreRise: popoverRiseOverCentre(
      root,
      { start: bottomStart, end: bottomEnd, centre: bottomCentre },
      centreSpan,
      {
        start: centreSharesStart ? raise : 0,
        end: centreSharesEnd ? raise : 0,
      },
    ),
    barBottom: barTaken.panelBottom,
    mapKeyBottom:
      mapKey && mapKey.height > 0 ? mapKey.top + mapKey.height : null,
    remPx: remPxOf(root),
    mapKeyMinimised: isMapKeyMinimised(slots.get("map-key")),
    ...statusOf(slots.get("bottom-centre")),
  };
}

/** Whether the key drawn in its slot says it is minimised to its chip. */
function isMapKeyMinimised(slot: HTMLElement | undefined): boolean {
  return slot?.querySelector('[data-minimised="true"]') != null;
}

/** 1rem in CSS pixels, the default 16 where the root has no computed size. */
function remPxOf(root: HTMLElement): number {
  const size = Number.parseFloat(
    getComputedStyle(root.ownerDocument.documentElement).fontSize,
  );
  return Number.isFinite(size) && size > 0 ? size : ROOT_FONT_SIZE_PX;
}

/** Whether two measurements are the same, so a repeat reports no change. */
export function sameMeasurements(
  a: Measurements | null,
  b: Measurements,
): boolean {
  return (
    a !== null &&
    (Object.keys(b) as (keyof Measurements)[]).every((key) => a[key] === b[key])
  );
}
