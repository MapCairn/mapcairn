// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { tokens } from "@mapcairn/theme";
import { style } from "@vanilla-extract/css";

/** The sections, stacked with room between them. */
export const content = style({
  display: "flex",
  flexDirection: "column",
  gap: tokens.space.xl,
  color: tokens.colour.text,
  fontFamily: tokens.type.family,
});
