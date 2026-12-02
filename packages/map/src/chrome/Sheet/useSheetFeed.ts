// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { useChromeLayout } from "../layoutContext";
import { useChromeSurface } from "../MapChrome/chromeSurface";
import type { SheetProps } from "./Sheet";

/** The properties of {@link SheetProps} that come from the chrome. */
export type SheetFeed = Pick<
  SheetProps,
  | "layout"
  | "viewportHeight"
  | "publishSheetTop"
  | "publishSheetDetent"
  | "publishPanelEdge"
>;

/**
 * What the chrome tells the sheet: the layout, the container's height and
 * where the sheet publishes the edges the bottom slots follow. Read it inside
 * `MapChrome`; outside, the sheet layout with nowhere to publish.
 */
export function useSheetFeed(): SheetFeed {
  const { layout, viewport, publishSheetTop } = useChromeLayout();
  const { publishSheetDetent, publishPanelEdge } = useChromeSurface();
  return {
    layout,
    viewportHeight: viewport.height,
    publishSheetTop,
    publishSheetDetent,
    publishPanelEdge,
  };
}
