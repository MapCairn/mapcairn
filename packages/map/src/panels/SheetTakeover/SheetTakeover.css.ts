// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { tokens } from "@mapcairn/theme";
import { style } from "@vanilla-extract/css";

/** The way back, then what replaced the panel's content. */
export const takeover = style({
  display: "flex",
  flexDirection: "column",
  gap: tokens.space.sm,
  color: tokens.colour.text,
  fontFamily: tokens.type.family,
});

/** The way back is as wide as its words. */
export const back = style({ alignSelf: "flex-start" });
