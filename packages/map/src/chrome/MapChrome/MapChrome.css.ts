// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import {
  PANEL_MAX_HEIGHT_EXCLUSIVE,
  PANEL_MIN_WIDTH,
  SHORT_PANEL_MIN_WIDTH,
} from "@mapcairn/core";
import { tokens, zLayer } from "@mapcairn/theme";
import { style } from "@vanilla-extract/css";
import { CHROME_CONTAINER } from "../commandsRoom";
import { safeArea } from "../safeArea";
import { chromeVar, chromeVars } from "./chromeVars";

/** Width of the side panel column: 360 px on the spacing scale (32 × 11.25). */
const panelWidth = `calc(${tokens.space.xl} * 11.25)`;

/** The screen inset plus the safe area on one side. */
const edge = (inset: string) => `calc(${tokens.space.inset} + ${inset})`;

/**
 * How far the bottom slots move clear of the side panel, along the reading
 * direction: the chrome measures a distance from the inline-start side, so
 * a right-to-left page negates it where it is used.
 */
const shiftX = chromeVar(chromeVars.bottomStartX, "0px");

const slideTransition = [
  `transform ${tokens.motion.duration.fast} ${tokens.motion.easing}`,
  `opacity ${tokens.motion.duration.base} ${tokens.motion.easing}`,
  `visibility 0s linear 0s`,
].join(", ");

/** The grid of the panel layout: search in a first column as wide as the side panel. The bar shares the cell under it with the key. */
const panelGrid = {
  gridTemplateColumns: `minmax(0, ${panelWidth}) minmax(0, 1fr) auto`,
  gridTemplateRows: "auto minmax(0, 1fr) auto",
  gridTemplateAreas: '"top . end" ". . end" "start . end-bottom"',
} as const;

/** The grid of the sheet layout while the bar takes the bottom edge: a row of its own under the bottom row. */
const barGrid = {
  gridTemplateRows: "auto minmax(0, 1fr) auto auto",
  gridTemplateAreas: '"top top" ". end" "start end-bottom" "bar bar"',
} as const;

/**
 * The media query that matches the panel layout `chooseLayout` picks, built
 * from the same constants. The server-rendered skeleton uses it because the
 * server cannot measure the container; the live chrome chooses in script.
 */
export const panelLayoutQuery = `(min-width: ${PANEL_MIN_WIDTH}px), (min-width: ${SHORT_PANEL_MIN_WIDTH}px) and (height < ${PANEL_MAX_HEIGHT_EXCLUSIVE}px)`;

/**
 * The chrome container. It fills its parent, is its own stacking context, and
 * lays the slots out on a grid with token gaps, so neighbours push apart
 * rather than overlap. Padding is the 12 px inset plus the safe area on every
 * side, which also covers the left and right notch in landscape.
 *
 * The container ignores the pointer, so the map below stays draggable in
 * every gap; each slot takes the pointer back.
 *
 * Sheet layout (narrow): search across the top, the end stack under it on
 * the right, the bottom row at the bottom, and under it the bar while there is
 * one (`data-bar`: a row only while the bar shows, because an empty row would
 * still take its gap). Panel layout: search in a first column as wide as the
 * side panel, the bar under it, the end stack top right.
 */
export const root = style({
  position: "relative",
  isolation: "isolate",
  boxSizing: "border-box",
  width: "100%",
  height: "100%",
  // The chrome's width, in its own text size, places the Commands button in
  // the pill or the bar (`commandsRoom`). Its width is the map's, not its
  // contents', so inline-size containment changes nothing.
  containerName: CHROME_CONTAINER,
  containerType: "inline-size",
  // `clip`, not `hidden`: a hidden box can still be scrolled by script, and
  // `scrollIntoView` on a heading in the translated sheet scrolled the whole
  // chrome off screen. `hidden` is the fallback where `clip` is unsupported.
  overflow: ["hidden", "clip"],
  pointerEvents: "none",
  display: "grid",
  gap: tokens.space.sm,
  paddingBlockStart: edge(safeArea.top),
  paddingInlineEnd: edge(safeArea.ltr.end),
  paddingBlockEnd: edge(safeArea.bottom),
  paddingInlineStart: edge(safeArea.ltr.start),
  gridTemplateColumns: "minmax(0, 1fr) auto",
  gridTemplateRows: "auto minmax(0, 1fr) auto",
  gridTemplateAreas: '"top top" ". end" "start end-bottom"',
  selectors: {
    '&[data-bar="true"]': barGrid,
    '&[data-layout="panel"]': panelGrid,
    '[dir="rtl"] &': {
      paddingInlineEnd: edge(safeArea.rtl.end),
      paddingInlineStart: edge(safeArea.rtl.start),
    },
  },
});

/**
 * The container of the server-rendered skeleton: {@link root} with the same
 * grid, padding and slot classes, but the layout chosen by a media query
 * instead of by measurement.
 */
export const skeletonRoot = style([
  root,
  {
    "@media": { [panelLayoutQuery]: panelGrid },
    selectors: {
      '&[data-bar="true"]': { "@media": { [panelLayoutQuery]: panelGrid } },
    },
  },
]);

/**
 * The map, full-bleed behind every slot. It is the page's `main` landmark and
 * the only part of the container that takes the pointer everywhere.
 */
export const background = style({
  position: "absolute",
  inset: 0,
  zIndex: zLayer("map"),
  pointerEvents: "auto",
});

const slotBase = {
  position: "relative",
  zIndex: zLayer("chrome"),
  pointerEvents: "auto",
  minWidth: 0,
  minHeight: 0,
} as const;

/**
 * The search pill: full width on narrow screens, the panel's width otherwise.
 * Its results hang below it without taking room, so while they show the slot
 * rides on the raised layer, over the end stack and the bar they cover.
 */
export const topStart = style({
  ...slotBase,
  gridArea: "top",
  alignSelf: "start",
  selectors: {
    '&:has([data-chrome="search-results"]:not([hidden]))': {
      zIndex: zLayer("chromeRaised"),
    },
  },
});

const hidden = {
  opacity: 0,
  visibility: "hidden",
  transition: [
    `transform ${tokens.motion.duration.fast} ${tokens.motion.easing}`,
    `opacity ${tokens.motion.duration.base} ${tokens.motion.easing}`,
    `visibility 0s linear ${tokens.motion.duration.base}`,
  ].join(", "),
} as const;

/**
 * Out of sight but still in the tab order, for the end stack while the search
 * results show. `visibility: hidden` would drop it from Tab at the moment focus
 * leaves the search field (the list is still open then), so Tab would skip it;
 * as it is, focus reaches the stack, the list closes and the stack returns.
 */
const steppedAside = {
  opacity: 0,
  pointerEvents: "none",
  transition: `opacity ${tokens.motion.duration.base} ${tokens.motion.easing}`,
} as const;

/** The bar's place in the panel layout: the first column's cell under the search pill, at its top. */
const panelBar = {
  gridArea: "2 / 1",
  alignSelf: "start",
  // The cell's own height is the most the bar may take: past it the buttons
  // scroll inside the bar (`barScroller`), so none is out of reach on a short
  // screen at large text.
  display: "flex",
  flexDirection: "column",
  maxBlockSize: "100%",
} as const;

/**
 * The bar of labelled tool buttons. Sheet layout: along the bottom edge, in a
 * row under the bottom row. Panel layout: under the search pill, above the
 * panel, which starts below it. It is left out of the layout (`display: none`)
 * while an open sheet or the drawing toolbar takes the bottom edge.
 */
export const bar = style({
  ...slotBase,
  gridArea: "bar",
  alignSelf: "end",
  selectors: {
    '&[data-covered="true"]': { display: "none" },
    '&[data-crowded="true"]': hidden,
    [`${root}[data-layout="panel"] &`]: panelBar,
    [`${root}[data-layout="panel"] &[data-covered="true"]`]: {
      display: "none",
    },
  },
});

/**
 * The server skeleton's bar: the same box, with the panel layout chosen by a
 * media query as for the skeleton's root. Not used by the live chrome, whose
 * container may be narrower than the page.
 */
export const skeletonBar = style([
  bar,
  { "@media": { [panelLayoutQuery]: panelBar } },
]);

/** The right-hand control column. Its own stylesheet caps and scrolls it. */
export const endStack = style({
  ...slotBase,
  gridArea: "end",
  alignSelf: "start",
  justifySelf: "end",
  selectors: {
    '&[data-crowded="true"]': hidden,
    // The results list is as wide as the pill and rides over this column, so
    // the stack steps out of the way while it shows. Its box stays, so nothing
    // moves. The list is open only while focus is in the search, so this holds
    // only then. In the panel layout the list is in the first column and never
    // reaches the stack.
    [`${root}[data-layout="sheet"]:has([data-chrome="search-results"]:not([hidden])) &`]:
      steppedAside,
  },
});

/** Shared by the bottom slots: they fade out while the sheet is at full. */
const bottomBase = {
  ...slotBase,
  alignSelf: "end",
  opacity: 1,
  transition: slideTransition,
} as const;

const whenHidden = `${root}[data-hide-bottom="true"] &`;

/**
 * A bottom slot's rise above the bottom-centre slot, which is zero while the
 * two share no width. It is the `translate` property, which the slots'
 * transitions do not list, so it follows the slot's height in the frame the
 * slot changes, while `transform` slides with the sheet. Each slot has its own,
 * so one the toolbar cannot reach holds still.
 */
const startRaise = `0 ${chromeVar(chromeVars.bottomStartRaise, "0px")}`;
const endRaise = `0 ${chromeVar(chromeVars.bottomEndRaise, "0px")}`;

/** Scale and coordinates. Rides above the sheet and moves right of the panel. */
export const bottomStart = style({
  ...bottomBase,
  gridArea: "start",
  justifySelf: "start",
  translate: startRaise,
  transform: `translate(${shiftX}, ${chromeVar(chromeVars.bottomLift, "0px")})`,
  selectors: {
    [whenHidden]: hidden,
    '[dir="rtl"] &': {
      transform: `translate(calc(-1 * ${shiftX}), ${chromeVar(chromeVars.bottomLift, "0px")})`,
    },
  },
});

/**
 * Measure toolbar, toasts and the tile-error banner, centred across the
 * bottom row. It rides above the sheet only; the start and end slots ride
 * above it in turn. In the panel layout it is centred in the space beside
 * the panel.
 */
export const bottomCentre = style({
  ...bottomBase,
  gridRow: 3,
  gridColumn: "1 / -1",
  justifySelf: "center",
  maxWidth: `calc(100% - ${shiftX})`,
  transform: `translate(calc(${shiftX} / 2), ${chromeVar(chromeVars.bottomLift, "0px")})`,
  selectors: {
    [whenHidden]: hidden,
    '[dir="rtl"] &': {
      transform: `translate(calc(${shiftX} / -2), ${chromeVar(chromeVars.bottomLift, "0px")})`,
    },
  },
});

/**
 * The map key, in the grid cell above the scale bar, aligned to its bottom
 * edge. The chrome moves it
 * up to a gap above the lifted bottom row and caps its height, and moves it
 * clear of the side panel the way it moves bottom-start. It gives way when
 * there is no room (`data-crowded`), while the sheet or side panel is open and
 * while the credits popover, which grows over this corner, is open.
 */
export const mapKey = style({
  ...bottomBase,
  gridRow: 2,
  gridColumn: 1,
  justifySelf: "start",
  maxWidth: "100%",
  translate: `0 calc(${chromeVar(chromeVars.mapKeyLift, "0px")} + ${chromeVar(chromeVars.mapKeyRaise, "0px")})`,
  transform: `translate(${shiftX}, ${chromeVar(chromeVars.bottomLift, "0px")})`,
  selectors: {
    '[dir="rtl"] &': {
      transform: `translate(calc(-1 * ${shiftX}), ${chromeVar(chromeVars.bottomLift, "0px")})`,
    },
    '&[data-crowded="true"]': hidden,
    [`${root}:has([data-chrome="sheet"][data-state="open"]) &`]: hidden,
    [`${root}:has([data-chrome="attribution-popover"]:not([hidden])) &`]:
      hidden,
  },
});

/** Attribution. Rides above the sheet with bottom-start. */
export const bottomEnd = style({
  ...bottomBase,
  gridArea: "end-bottom",
  justifySelf: "end",
  translate: endRaise,
  transform: `translateY(${chromeVar(chromeVars.bottomLift, "0px")})`,
  selectors: { [whenHidden]: hidden },
});

// Last in the file: a style added earlier renumbers the class names after it,
// which the server skeleton shares.
/** The chrome element's own box: none, so its root is the map's own child. */
export const elementHost = style({ display: "contents" });
