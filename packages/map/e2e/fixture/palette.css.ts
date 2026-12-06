// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { style } from "@vanilla-extract/css";

/** The map takes the whole viewport, as a map page gives it. */
export const map = style({ display: "block", height: "100dvh" });

/** The page's own control that opens the palette, over the map's corner. */
export const opener = style({
  position: "fixed",
  insetBlockStart: 0,
  insetInlineStart: 0,
  zIndex: 1,
  minBlockSize: 44,
  minInlineSize: 44,
});
