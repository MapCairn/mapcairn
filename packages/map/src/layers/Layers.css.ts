// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { focusRingStyle, mapOverlayTokens, tokens } from "@mapcairn/theme";
import { globalStyle, style } from "@vanilla-extract/css";

const small = {
  fontSize: tokens.type.small.size,
  lineHeight: tokens.type.small.lineHeight,
  letterSpacing: tokens.type.small.tracking,
} as const;

/** The halo under the open card's ring, so it reads on any basemap. */
export const selectionHalo = style({
  fill: "none",
  stroke: mapOverlayTokens.halo,
  strokeWidth: `calc(${tokens.space.xxs} + 2 * ${tokens.focus.innerWidth})`,
});

/** The solid ring round the point, or outline round the line or area, whose card is open. */
export const selectionRing = style({
  fill: "none",
  stroke: mapOverlayTokens.selection,
  strokeWidth: tokens.space.xxs,
});

/** The solid halo under a selected feature's dashed outline or ring. */
export const highlightHalo = style([selectionHalo]);

/** The ring or dashed outline round a feature in the selected set. The dashes are the second signal beside colour. */
export const highlightRing = style({
  fill: "none",
  stroke: mapOverlayTokens.selection,
  strokeWidth: tokens.space.xxs,
});

/** An outline's dashes, so a selected polygon or line differs from the open card's solid ring. */
export const highlightDashes = style([
  highlightRing,
  { strokeDasharray: `${tokens.space.xs} ${tokens.space.xs}` },
]);

/** The dashed outline of a selected area seen whole, with the selection tint inside. */
export const highlightArea = style([
  highlightDashes,
  { fill: mapOverlayTokens.selectionFill },
]);

/** The disc of a check badge. */
export const highlightBadge = style({
  fill: mapOverlayTokens.selection,
  stroke: mapOverlayTokens.halo,
  strokeWidth: tokens.focus.innerWidth,
});

/** The tick inside a check badge. */
export const highlightCheck = style({
  fill: "none",
  stroke: mapOverlayTokens.halo,
  strokeWidth: tokens.focus.innerWidth,
  strokeLinecap: "round",
  strokeLinejoin: "round",
});

/** A marker glyph. Its edge and halo are drawn in the SVG, the same as on the map. */
export const glyph = style({
  flexShrink: 0,
});

/** Groups of layers, stacked. Each group draws its own space and hairline above its heading, so nothing here adds a gap. */
export const groups = style({
  display: "flex",
  flexDirection: "column",
});

/**
 * One group: its heading, then its layers. A group after the first sits a
 * large step below the one before it, under a hairline, and its heading sits a
 * small step above its own first row, so a heading labels the group under it
 * and not the one above.
 */
export const group = style({
  display: "flex",
  flexDirection: "column",
  gap: tokens.space.xs,
  selectors: {
    "& + &": {
      paddingBlockStart: tokens.space.lg,
      borderBlockStart: `1px solid ${tokens.colour.hairline}`,
    },
  },
});

/** A group's heading, with its Turn off action at the end. It wraps on a narrow sheet. */
export const groupHeader = style({
  display: "flex",
  flexWrap: "wrap",
  alignItems: "center",
  justifyContent: "space-between",
  gap: tokens.space.xs,
});

/** The Turn off all button with its status and Undo below it. */
export const turnOffRow = style({
  display: "flex",
  flexDirection: "column",
  alignItems: "flex-start",
  gap: tokens.space.xs,
});

/**
 * A group's Turn off button and its status. The wrapper draws no box, so both
 * join the heading's row: the button at its end, and the status, as wide as
 * the row, on a line of its own.
 */
export const groupActions = style({ display: "contents" });

/**
 * A group's Turn off button. It takes back the horizontal padding that
 * `Button` gives every variant (`paddingInline: tokens.space.md`), so its
 * words line up with the group heading when they wrap under it and with the
 * sheet's edge when they sit at the end of its row. It follows that padding:
 * change the two together.
 */
export const groupTurnOff = style({
  marginInline: `calc(-1 * ${tokens.space.md})`,
});

/** The count inside the Turn off all button, such as "3 on". */
export const turnOffCount = style({
  fontWeight: tokens.type.weight.regular,
  fontVariantNumeric: "tabular-nums",
});

/** What a Turn off action says once it has run, with Undo after it. */
export const undoStatus = style({
  display: "flex",
  flexWrap: "wrap",
  alignItems: "center",
  gap: tokens.space.xs,
  boxSizing: "border-box",
  width: "100%",
  color: tokens.colour.text,
  fontSize: tokens.type.body.size,
  lineHeight: tokens.type.body.lineHeight,
  letterSpacing: tokens.type.body.tracking,
  fontVariantNumeric: "tabular-nums",
});

/** The plain list of layers in a group. */
export const layerList = style({
  display: "flex",
  flexDirection: "column",
  margin: 0,
  padding: 0,
  listStyle: "none",
});

/** One layer, separated from the next by a hairline. */
export const layerItem = style({
  display: "flex",
  flexDirection: "column",
  gap: tokens.space.sm,
  paddingBlock: tokens.space.sm,
  selectors: {
    "& + &": { borderBlockStart: `1px solid ${tokens.colour.hairline}` },
    // The group's own gap sets the room under its heading.
    "&:first-child": { paddingBlockStart: 0 },
  },
});

/** The Order on the map list. */
export const orderList = style({
  display: "flex",
  flexDirection: "column",
  margin: 0,
  padding: 0,
  listStyle: "none",
});

/** One layer in the order: its name and its two buttons, separated from the next by a hairline. */
export const orderRow = style({
  display: "flex",
  alignItems: "center",
  gap: tokens.space.sm,
  minHeight: tokens.size.minTarget,
  selectors: {
    "& + &": { borderBlockStart: `1px solid ${tokens.colour.hairline}` },
  },
});

/** A layer's name in the order. It wraps rather than overflow. */
export const orderName = style({
  flex: 1,
  minWidth: 0,
  overflowWrap: "anywhere",
});

/** A row's Move up and Move down buttons. */
export const orderActions = style({
  display: "flex",
  flexShrink: 0,
  gap: tokens.space.xs,
});

/** Muted supporting text: data cost, status, notes. */
export const muted = style({
  margin: 0,
  color: tokens.colour.textMuted,
  ...small,
  fontVariantNumeric: "tabular-nums",
});

/** The text above the layers, saying nothing loads until a layer is on. */
export const intro = style({
  margin: 0,
  color: tokens.colour.textMuted,
  ...small,
});

/** The status line with an optional Retry button. */
export const status = style({
  display: "flex",
  flexWrap: "wrap",
  alignItems: "center",
  gap: tokens.space.xs,
  margin: 0,
  color: tokens.colour.textMuted,
  ...small,
  fontVariantNumeric: "tabular-nums",
});

/** The error part of a status line, in the danger colour beside its icon. */
export const statusError = style({
  display: "inline-flex",
  alignItems: "center",
  gap: tokens.space.xxs,
  color: tokens.colour.danger,
});

/** A status line's words beside their icon, in the line's own muted colour: waiting, or some layers left out. */
export const statusWaiting = style({
  display: "inline-flex",
  alignItems: "center",
  gap: tokens.space.xxs,
});

/** A layer's controls and everything shown while it is on. */
export const details = style({
  display: "flex",
  flexDirection: "column",
  gap: tokens.space.sm,
});

/** The disclosure that holds a layer's controls, key, list and downloads under its summary. */
export const disclosure = style({
  display: "flex",
  flexDirection: "column",
  gap: tokens.space.xs,
});

/** A labelled control: the visible label, then the control. */
export const field = style({
  display: "flex",
  flexDirection: "column",
  gap: tokens.space.xxs,
  color: tokens.colour.textMuted,
  fontWeight: tokens.type.weight.semibold,
  ...small,
});

/** A date and time control: a fieldset with no frame of its own. */
export const timeField = style({
  display: "flex",
  flexDirection: "column",
  gap: tokens.space.xs,
  minWidth: 0,
  margin: 0,
  padding: 0,
  border: "none",
});

/** The date and time control's visible name, styled as every control label. */
export const timeLegend = style({
  padding: 0,
  marginBlockEnd: tokens.space.xs,
  color: tokens.colour.textMuted,
  fontWeight: tokens.type.weight.semibold,
  ...small,
});

/** The date and the time side by side, wrapping on a narrow sheet. */
export const timeInputs = style({
  display: "flex",
  flexWrap: "wrap",
  gap: tokens.space.sm,
});

/** The legend: one entry per colour, each with its words. */
export const legend = style({
  display: "flex",
  flexWrap: "wrap",
  gap: tokens.space.xs,
  margin: 0,
  padding: 0,
  listStyle: "none",
  color: tokens.colour.text,
  ...small,
});

/** The legend with one entry on each row, for a panel too narrow to wrap them side by side. */
export const legendStacked = style([
  legend,
  { flexDirection: "column", flexWrap: "nowrap", gap: tokens.space.xxs },
]);

/** One legend entry: the glyph and its label. */
export const legendEntry = style({
  display: "inline-flex",
  alignItems: "center",
  gap: tokens.space.xxs,
  marginInlineEnd: tokens.space.sm,
  minWidth: 0,
  maxWidth: "100%",
  overflowWrap: "anywhere",
});

/** A legend label that can wrap even when it contains an unbroken unit. */
export const legendLabel = style({
  minWidth: 0,
  overflowWrap: "anywhere",
});

/**
 * One entry of a stacked legend. Every glyph is centred in a column of one
 * fixed width, so the words line up whatever the markers' sizes.
 */
export const legendEntryStacked = style({
  display: "grid",
  gridTemplateColumns: `calc(${tokens.space.xl} * 1.25) minmax(0, 1fr)`,
  alignItems: "center",
  columnGap: tokens.space.xs,
  minWidth: 0,
  overflowWrap: "anywhere",
});

globalStyle(`${legendEntryStacked} > svg`, { justifySelf: "center" });

/** A words-only row has no glyph, so its words use the whole row. */
globalStyle(`${legendEntryStacked} > ${legendLabel}:only-child`, {
  gridColumn: "1 / -1",
});

/** The hazard note, with its icon. */
export const disclaimer = style({
  display: "flex",
  alignItems: "flex-start",
  gap: tokens.space.xs,
  margin: 0,
  color: tokens.colour.text,
  ...small,
});

/** The note, the save buttons and the outcome of saving a layer's features. */
export const saveFeatures = style({
  border: 0,
  margin: 0,
  padding: 0,
  minWidth: 0,
  display: "flex",
  flexDirection: "column",
  gap: tokens.space.xs,
});

/** The save buttons in equal columns that drop to one column, each full width, when two do not fit. */
export const saveActions = style({
  display: "grid",
  gridTemplateColumns: "repeat(auto-fit, minmax(12rem, 1fr))",
  gap: tokens.space.xs,
});

/** The result of saving, whose file name may break anywhere rather than overflow. */
export const saveOutcome = style({
  overflowWrap: "anywhere",
});

/** The collapsible list of loaded features. */
export const featureList = style({
  display: "flex",
  flexDirection: "column",
  gap: tokens.space.xs,
});

/** The summary that opens the list: a full target with a focus ring. */
export const listSummary = style({
  display: "flex",
  alignItems: "center",
  minHeight: tokens.size.minTarget,
  cursor: "pointer",
  color: tokens.colour.accent,
  fontWeight: tokens.type.weight.semibold,
  fontSize: tokens.type.body.size,
  lineHeight: tokens.type.body.lineHeight,
  selectors: { "&:focus-visible": focusRingStyle },
});

/** The rows of the list. */
export const rows = style({
  display: "flex",
  flexDirection: "column",
  margin: 0,
  padding: 0,
  listStyle: "none",
});

/** One row's list item, with a hairline between rows. */
export const rowItem = style({
  margin: 0,
  padding: 0,
  selectors: {
    "& + &": { borderBlockStart: `1px solid ${tokens.colour.hairline}` },
  },
});

/** A row: a full-width button that shows the feature on the map. */
export const row = style({
  display: "flex",
  alignItems: "center",
  gap: tokens.space.sm,
  boxSizing: "border-box",
  width: "100%",
  minHeight: tokens.size.control,
  margin: 0,
  paddingBlock: tokens.space.xs,
  paddingInline: tokens.space.md,
  border: "none",
  backgroundColor: "transparent",
  color: tokens.colour.text,
  fontFamily: tokens.type.family,
  textAlign: "start",
  cursor: "pointer",
  selectors: {
    "&:focus-visible": focusRingStyle,
    "&:active": { backgroundColor: tokens.colour.hairline },
  },
  "@media": {
    "(hover: hover)": {
      selectors: { "&:hover": { backgroundColor: tokens.colour.hairline } },
    },
  },
});

/** The row's two lines of text. */
export const rowText = style({
  display: "flex",
  flexDirection: "column",
  minWidth: 0,
});

/** The row's first line. */
export const rowTitle = style({
  fontSize: tokens.type.body.size,
  lineHeight: tokens.type.body.lineHeight,
  letterSpacing: tokens.type.body.tracking,
  overflowWrap: "anywhere",
});

/** The row's second line. */
export const rowSecondary = style({
  color: tokens.colour.textMuted,
  ...small,
  fontVariantNumeric: "tabular-nums",
  overflowWrap: "anywhere",
});

/** The feature card. The sheet or panel provides the surface. */
export const card = style({
  display: "flex",
  flexDirection: "column",
  gap: tokens.space.xs,
  color: tokens.colour.text,
  fontSize: tokens.type.body.size,
  lineHeight: tokens.type.body.lineHeight,
  letterSpacing: tokens.type.body.tracking,
});

/** The card heading and its close button. */
export const cardHeader = style({
  display: "flex",
  alignItems: "flex-start",
  justifyContent: "space-between",
  gap: tokens.space.sm,
});

/** The card heading. It takes focus by script when a tap opens the card. */
export const cardHeading = style({
  margin: 0,
  fontSize: tokens.type.large.size,
  fontWeight: tokens.type.weight.semibold,
  lineHeight: tokens.type.large.lineHeight,
  letterSpacing: tokens.type.large.tracking,
  overflowWrap: "anywhere",
  selectors: {
    "&:focus-visible": focusRingStyle,
    "&:focus:not(:focus-visible)": { outline: "none" },
  },
});

/** A line of the card. */
export const cardLine = style({
  margin: 0,
  overflowWrap: "anywhere",
  fontVariantNumeric: "tabular-nums",
});

/** The category or step of the feature: its glyph and words. */
export const cardLevel = style({
  display: "flex",
  alignItems: "center",
  gap: tokens.space.xs,
  margin: 0,
  fontWeight: tokens.type.weight.semibold,
});

/** The link to the provider's page. */
export const cardLink = style({
  alignSelf: "flex-start",
  color: tokens.colour.accent,
  selectors: { "&:focus-visible": focusRingStyle },
});

/** The card's facts, close together: one line of text and a small step between them. */
export const cardLines = style({
  display: "flex",
  flexDirection: "column",
  gap: tokens.space.xxs,
});

/**
 * The card's buttons: equal columns that fill the row. A column is at least four
 * controls wide, so a label never wraps in a narrow panel, where they stack at
 * one width, and a wide sheet puts them side by side.
 */
export const cardActions = style({
  display: "grid",
  gridTemplateColumns: `repeat(auto-fit, minmax(min(100%, calc(${tokens.size.control} * 4)), 1fr))`,
  gap: tokens.space.xs,
  marginBlockStart: tokens.space.xs,
});
