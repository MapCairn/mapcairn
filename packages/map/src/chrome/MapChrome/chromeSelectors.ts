// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import type { ChromeLayout, LatLng } from "@mapcairn/core";
import type { SheetFeed } from "../Sheet/sheetFeed";
import type { ChromeSession, ChromeState } from "./chromeSession";

/**
 * Where the chrome leaves the map free: its layout, its size and the open
 * panel's far edge. What the parts that keep clear of the sheet or the side
 * panel take, as a property.
 */
export interface ChromeGeometry {
  /** Bottom sheet on narrow, tall screens; side panel from 768px wide, or under 500px tall and at least 480px wide. */
  readonly layout: ChromeLayout;
  /** The size of the chrome container, in CSS pixels. */
  readonly viewport: { readonly width: number; readonly height: number };
  /** The distance from inline-start to the open panel's far edge, in px. Null in the sheet layout or before measurement. */
  readonly panelEdge: number | null;
  /** Where the bottom-centre slot (the Draw toolbar and any status lines above it) starts, in px from the container's top, or null while nothing floats there. A fit keeps clear of it. */
  readonly toolbarTop?: number | null;
  /** The lower edge of what floats at the top start, in px from the container's top, or null before the first measurement. A fit keeps clear of it. */
  readonly topStartBottom?: number | null;
  /** How far the end stack reaches in from the end edge, in px, or null while it is not measured. A fit keeps clear of it. */
  readonly endStackEdge?: number | null;
}

/*
 * What the parts around the chrome take from the session's state, as pure
 * functions of it. The mount reads the state once (`ChromeSession.getState`) and hands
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
  toolbarTop,
  topStartBottom,
  endStackEdge,
}: ChromeState): ChromeGeometry {
  return {
    layout,
    viewport: { width, height },
    panelEdge,
    toolbarTop,
    topStartBottom,
    endStackEdge,
  };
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
    publishSheetDrag: session.publishSheetDrag,
    publishSheetDetent: session.publishSheetDetent,
    publishPanelEdge: session.publishPanelEdge,
  };
}
