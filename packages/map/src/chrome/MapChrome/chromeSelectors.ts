// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import type { ChromeLayout, LatLng } from "@mapcairn/core";
import type { ChromeGeometry } from "../layoutContext";
import type { SheetFeed } from "../Sheet/sheetFeed";
import type { ChromeSession, ChromeState } from "./chromeSession";

/*
 * What the parts around the chrome take from the session's state, as pure
 * functions of it. The mount reads the state once (`useChromeState`) and hands
 * each part what it needs, so no part reads the chrome through context.
 */

/**
 * Where the chrome leaves the map free: its layout, its size and the open
 * panel's far edge, for the parts that keep clear of the sheet or the side
 * panel.
 */
export function chromeGeometryOf({
  layout,
  width,
  height,
  panelEdge,
}: ChromeState): ChromeGeometry {
  return { layout, viewport: { width, height }, panelEdge };
}

/**
 * The height the end stack may judge its zoom group by: the height without
 * status messages where the chrome gives one, else the stack's own, and no
 * limit before the first measurement.
 */
export function endStackHeightOf({
  endStackMaxHeight,
  endStackZoomHeight,
}: ChromeState): number {
  return endStackZoomHeight ?? endStackMaxHeight ?? Number.POSITIVE_INFINITY;
}

/**
 * What the bottom-start readout shows. The cursor coordinates need a fine
 * pointer. The zoom level also needs the side panel layout, so a narrow window
 * keeps the coordinates but not the zoom, and a phone has neither: the readout
 * stays as short as the scale bar on a touch screen.
 */
export function readoutFor(
  layout: ChromeLayout,
  finePointer: boolean,
  cursor: LatLng | null,
): { readonly latlng: LatLng | null; readonly showZoom: boolean } {
  return {
    latlng: finePointer ? cursor : null,
    showZoom: finePointer && layout === "panel",
  };
}

/**
 * What the chrome tells the sheet: the layout, the container's height and
 * where the sheet publishes the edges the bottom slots follow, which are the
 * session's.
 */
export function sheetFeedOf(
  session: ChromeSession,
  { layout, height }: ChromeState,
): SheetFeed {
  return {
    layout,
    viewportHeight: height,
    publishSheetTop: session.publishSheetTop,
    publishSheetDetent: session.publishSheetDetent,
    publishPanelEdge: session.publishPanelEdge,
  };
}
