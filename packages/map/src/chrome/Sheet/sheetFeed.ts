// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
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
