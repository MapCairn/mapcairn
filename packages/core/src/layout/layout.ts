// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import type { SheetDetent } from "../sheet/sheet";

/**
 * How the map options surface is presented.
 *
 * @internal
 */
export type ChromeLayout = "sheet" | "panel";

/**
 * Width from which the surface is a side panel rather than a bottom sheet.
 *
 * @internal
 */
export const PANEL_MIN_WIDTH = 768;

/**
 * Height below which the surface is a side panel, where the width allows it
 * ({@link SHORT_PANEL_MIN_WIDTH}).
 *
 * @internal
 */
export const PANEL_MAX_HEIGHT_EXCLUSIVE = 500;

/**
 * Width from which a short box (under {@link PANEL_MAX_HEIGHT_EXCLUSIVE} high)
 * is a side panel: the panel's 360px column, the end stack beside it and a
 * margin of map. A narrower short box is a bottom sheet, whose detents fit any
 * height, so the panel never covers the end stack. The panel's column is a fixed
 * 360 px while the controls scale with the text size; the browser-route
 * `embed-size` spec checks the panel and the end stack stay apart at 200 percent
 * text from this width.
 *
 * @internal
 */
export const SHORT_PANEL_MIN_WIDTH = 480;

/**
 * Chooses the presentation for a viewport: a side panel from 768px wide or on
 * a screen shorter than 500px that is at least 480px wide, otherwise a bottom
 * sheet.
 *
 * @internal
 */
export function chooseLayout(viewport: {
  width: number;
  height: number;
}): ChromeLayout {
  if (viewport.width >= PANEL_MIN_WIDTH) {
    return "panel";
  }
  return viewport.height < PANEL_MAX_HEIGHT_EXCLUSIVE &&
    viewport.width >= SHORT_PANEL_MIN_WIDTH
    ? "panel"
    : "sheet";
}

/**
 * Whether a viewport is a phone's, in either orientation: narrower than
 * {@link PANEL_MIN_WIDTH} (the bottom sheet) or shorter than
 * {@link PANEL_MAX_HEIGHT_EXCLUSIVE} (a phone on its side, which gets the side
 * panel). A short desktop window counts too. The map key starts minimized
 * here, because the screen is small.
 *
 * @internal
 */
export function isCompactViewport(viewport: {
  width: number;
  height: number;
}): boolean {
  return (
    chooseLayout(viewport) === "sheet" ||
    viewport.height < PANEL_MAX_HEIGHT_EXCLUSIVE
  );
}

/**
 * Offsets that keep the bottom slots clear of the surfaces above them.
 *
 * @internal
 */
export interface BottomSlotLayout {
  /** Rightwards shift of bottom-start, in pixels. Never negative. */
  readonly bottomStartTranslateX: number;
  /** Vertical shift of bottom-start. Zero or negative (upwards). */
  readonly bottomStartTranslateY: number;
  /** Vertical shift of bottom-end. Zero or negative (upwards). */
  readonly bottomEndTranslateY: number;
  /** True when the bottom slots should be hidden (sheet at the full detent). */
  readonly hideBottomSlots: boolean;
}

/**
 * Where the bottom slots sit relative to their resting place, which is
 * `inset` above the bottom edge and `inset` in from the side.
 *
 * @param input - The fields, by name:
 *   - `layout`: `"none"` when no sheet or panel is shown (the measure
 *     toolbar may still be).
 *   - `sheetTopEdge`: Distance from the top of the viewport to the
 *     sheet's top edge. Used only in the `"sheet"` layout.
 *   - `panelRightEdge`: Distance from the left of the viewport to the
 *     panel's right edge. Used only in the `"panel"` layout.
 *   - `measureToolbarTop`: Distance from the top of the viewport to
 *     the measure toolbar, when it is showing.
 * @remarks Both bottom slots ride `inset` above the highest of the sheet's
 *   top edge and the toolbar's top. A side panel moves only bottom-start,
 *   sideways. The result never lifts further than the viewport is tall.
 *
 * @internal
 */
export function computeBottomSlotLayout(input: {
  layout: ChromeLayout | "none";
  viewportWidth: number;
  viewportHeight: number;
  sheetTopEdge: number | null;
  sheetDetent: SheetDetent | null;
  panelRightEdge: number | null;
  measureToolbarTop: number | null;
  inset: number;
}): BottomSlotLayout {
  const {
    layout,
    viewportWidth,
    viewportHeight,
    sheetTopEdge,
    sheetDetent,
    panelRightEdge,
    measureToolbarTop,
    inset,
  } = input;

  const obstructions: number[] = [];
  if (layout === "sheet" && sheetTopEdge !== null) {
    obstructions.push(sheetTopEdge);
  }
  if (measureToolbarTop !== null) {
    obstructions.push(measureToolbarTop);
  }

  let lift = 0;
  if (obstructions.length > 0) {
    const restingBottom = viewportHeight - inset;
    const wantedBottom = Math.min(...obstructions) - inset;
    const offset = wantedBottom - restingBottom;
    // Only ever lift: a surface below the viewport edge must not push the
    // slots down, and a negative -0 would be a pointless "move".
    lift = offset < 0 ? Math.max(-viewportHeight, offset) : 0;
  }

  let shiftX = 0;
  if (layout === "panel" && panelRightEdge !== null) {
    const restingLeft = inset;
    const wantedLeft = panelRightEdge + inset;
    shiftX = Math.max(0, Math.min(viewportWidth, wantedLeft - restingLeft));
  }

  return {
    bottomStartTranslateX: shiftX,
    bottomStartTranslateY: lift,
    bottomEndTranslateY: lift,
    hideBottomSlots: layout === "sheet" && sheetDetent === "full",
  };
}

/**
 * The tallest the end stack may be before it scrolls.
 * @param input - The fields, by name:
 *   - `topOffset`: Distance from the top of the viewport to the
 *     stack's first control.
 *   - `bottomReserved`: Space below the stack that must stay clear,
 *     such as the bottom slots.
 *   - `inset`: Gap kept to the bottom edge.
 *
 * @internal
 */
export function computeEndStackMaxHeight(input: {
  viewportHeight: number;
  topOffset: number;
  bottomReserved: number;
  inset: number;
}): number {
  const { viewportHeight, topOffset, bottomReserved, inset } = input;
  return Math.max(0, viewportHeight - topOffset - bottomReserved - inset);
}

/**
 * Whether to show the zoom buttons, and whether height alone hid them.
 *
 * @internal
 */
export interface ZoomButtonVisibility {
  /** Whether the zoom buttons are shown. */
  readonly show: boolean;
  /** True when the device default would show them but the stack is too short. */
  readonly yieldedToHeight: boolean;
}

/**
 * Decides whether to show the zoom buttons.
 * @param input - The fields, by name:
 *   - `setting`: The user's setting. An explicit `true` always shows
 *     them (the stack scrolls instead of hiding them) and an explicit `false`
 *     never does. `null` uses the device default: shown for a fine pointer
 *     unless there is less than `minHeightForZoom` available.
 *
 * @internal
 */
export function shouldShowZoomButtons(input: {
  setting: boolean | null;
  finePointer: boolean;
  availableHeight: number;
  minHeightForZoom: number;
}): ZoomButtonVisibility {
  const { setting, finePointer, availableHeight, minHeightForZoom } = input;
  if (setting !== null) {
    return { show: setting, yieldedToHeight: false };
  }
  if (!finePointer) {
    return { show: false, yieldedToHeight: false };
  }
  if (availableHeight < minHeightForZoom) {
    return { show: false, yieldedToHeight: true };
  }
  return { show: true, yieldedToHeight: false };
}

/** The reading direction of a page or element. */
export type ReadingDirection = "ltr" | "rtl";

/**
 * How far a box's far edge is from the inline-start side of its container:
 * from the left when reading left to right, from the right when reading right
 * to left. Layout offsets are always from the left, so a right-to-left page
 * needs the container's width to turn them round.
 *
 * @internal
 */
export function inlineDistanceToFarEdge(input: {
  offsetLeft: number;
  offsetWidth: number;
  containerWidth: number;
  direction: ReadingDirection;
}): number {
  return input.direction === "rtl"
    ? input.containerWidth - input.offsetLeft
    : input.offsetLeft + input.offsetWidth;
}

/**
 * Whether `box` starts at least `gap` pixels past where `anchor` ends along the
 * reading direction: to the right of it when reading left to right, to the
 * left when reading right to left.
 *
 * @internal
 */
export function clearsInlineEnd(
  anchor: { left: number; right: number },
  box: { left: number; right: number },
  gap: number,
  direction: ReadingDirection,
): boolean {
  return direction === "rtl"
    ? box.right <= anchor.left - gap
    : box.left >= anchor.right + gap;
}
