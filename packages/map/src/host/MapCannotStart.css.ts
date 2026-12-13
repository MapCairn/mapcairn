// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { focusRingStyle, mapOverlayTokens, tokens } from "@mapcairn/theme";
import { style } from "@vanilla-extract/css";

/** The page's `main` landmark around the notice, filling the box the map would. */
export const main = style({
  display: "block",
  width: "100%",
  height: "100%",
});

/** Takes the map's place, in the map's background colour, and centres the notice. */
export const root = style({
  display: "grid",
  placeItems: "center",
  boxSizing: "border-box",
  width: "100%",
  height: "100%",
  padding: tokens.space.md,
  overflowY: "auto",
  backgroundColor: mapOverlayTokens.background,
  selectors: { "&:focus-visible": focusRingStyle },
});

/** The notice: opaque, so it reads the same in either theme. */
export const notice = style({
  boxSizing: "border-box",
  maxWidth: "32rem",
  margin: 0,
  padding: tokens.space.lg,
  borderRadius: tokens.radius.sheet,
  backgroundColor: tokens.colour.surfaceRaised,
  boxShadow: tokens.shadow.sheet,
  color: tokens.colour.text,
  fontFamily: tokens.type.family,
  fontSize: tokens.type.body.size,
  lineHeight: tokens.type.body.lineHeight,
});
