// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { focusRingStyle, tokens } from "@mapcairn/theme";
import { style } from "@vanilla-extract/css";

/** The scrolling page: the document is fixed for the map, so this scrolls itself. */
export const scroller = style({
  height: "100%",
  overflowY: "auto",
  overscrollBehavior: "contain",
  backgroundColor: tokens.colour.pageBackground,
});

/** The reading column. */
export const page = style({
  display: "flex",
  flexDirection: "column",
  gap: tokens.space.md,
  maxWidth: "42rem",
  margin: "0 auto",
  padding: `${tokens.space.xl} ${tokens.space.inset}`,
  color: tokens.colour.text,
});

/** The `h1`, in the same title type as the error page's, so the full pages match. */
export const heading = style({
  margin: 0,
  fontSize: tokens.type.title.size,
  lineHeight: tokens.type.title.lineHeight,
  letterSpacing: tokens.type.title.tracking,
  fontWeight: tokens.type.weight.semibold,
});

/** Each section's `h2`, one size down from the heading, with a little space above to set the sections apart. */
export const sectionTitle = style({
  margin: 0,
  paddingTop: tokens.space.sm,
  fontSize: tokens.type.large.size,
  lineHeight: tokens.type.large.lineHeight,
  letterSpacing: tokens.type.large.tracking,
  fontWeight: tokens.type.weight.semibold,
});

/** A paragraph of the policy. {@link updated} builds on it. */
export const body = style({
  margin: 0,
  fontSize: tokens.type.body.size,
  lineHeight: tokens.type.body.lineHeight,
  letterSpacing: tokens.type.body.tracking,
});

/** The "Last updated" line: a muted paragraph whose date figures keep a fixed width. */
export const updated = style([
  body,
  {
    color: tokens.colour.textMuted,
    fontVariantNumeric: "tabular-nums",
  },
]);

/** A link in running text, with no extra line box or target-size expansion. */
export const inlineLink = style({
  color: tokens.colour.accent,
  textUnderlineOffset: "0.2em",
  borderRadius: tokens.radius.inner,
  selectors: { "&:focus-visible": focusRingStyle },
});

/** A standalone link: a full-size target (WCAG 2.5.8), its text centred in it. */
export const link = style([
  inlineLink,
  {
    display: "inline-flex",
    alignItems: "center",
    minHeight: tokens.size.minTarget,
  },
]);
