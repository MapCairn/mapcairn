// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import type { SheetProps } from "./sheetProps";

/** The properties of {@link SheetProps} that come from the chrome. */
export type SheetFeed = Pick<
  SheetProps,
  | "layout"
  | "viewportHeight"
  | "publishSheetTop"
  | "publishSheetDrag"
  | "publishSheetDetent"
  | "publishPanelEdge"
>;
