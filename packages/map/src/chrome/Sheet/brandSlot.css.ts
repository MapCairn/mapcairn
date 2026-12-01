// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { tokens } from "@mapcairn/theme";
import { style } from "@vanilla-extract/css";

/** Takes no box of its own, so the container sits in the sheet's brand row. */
export const slot = style({ display: "contents" });

/** The element's container, laid out as the sheet lays out its brand row. */
export const container = style({
  display: "flex",
  alignItems: "center",
  gap: tokens.space.xs,
});
