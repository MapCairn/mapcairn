// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { style } from "@vanilla-extract/css";

/**
 * Hides content visually while keeping it available to assistive technology.
 * The clip pattern, not `display: none`, so screen readers still read it. The
 * negative margin keeps its one-pixel box from adding scrollable overflow at
 * the end of a scrolling page; it is the SDK's pattern, kept the same.
 */
export const visuallyHidden = style({
  position: "absolute",
  width: 1,
  height: 1,
  margin: -1,
  padding: 0,
  border: 0,
  overflow: "hidden",
  clip: "rect(0 0 0 0)",
  clipPath: "inset(50%)",
  whiteSpace: "nowrap",
});
