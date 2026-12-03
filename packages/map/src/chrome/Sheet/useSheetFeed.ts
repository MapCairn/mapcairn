// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { useChromeLayout } from "../layoutContext";
import { useChromeSurface } from "../MapChrome/chromeSurface";
import type { SheetFeed } from "./sheetFeed";

/**
 * What the chrome tells the sheet, read from the context `MapChrome` provides:
 * the layout, the container's height and where the sheet publishes the edges
 * the bottom slots follow. Test support reads the sheet this way; the mount
 * hands the same values over with `sheetFeedOf`.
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
