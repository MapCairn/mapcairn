// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
/**
 * The page's base styles: the one global stylesheet besides the tokens and
 * the engine style file. Imported by each page's client entry, so it is linked in the server
 * HTML and the first paint already has the theme's colours and type.
 *
 * Importing `tokens` here (and using it) also pulls the token stylesheet into
 * the page, because `@mapcairn/theme` is side-effect free and only a used import
 * keeps its CSS.
 */
import { focusRingStyle, tokens } from "@mapcairn/theme";
import { globalStyle } from "@vanilla-extract/css";

const DARK = ':root[data-theme="dark"]';
/** No `data-theme` means the pre-paint script did not run, so the system decides. */
const NO_SCRIPT = ":root:not([data-theme])";

globalStyle("*, *::before, *::after", {
  boxSizing: "border-box",
});

// The app is a full-screen map: the document never scrolls or bounces, and
// pages that need to scroll (the privacy policy) scroll their own container.
globalStyle("html, body", {
  position: "fixed",
  inset: 0,
  margin: 0,
  height: "100dvh",
  overflow: "hidden",
  overscrollBehavior: "none",
  "@supports": {
    "not (height: 100dvh)": {
      height: "100vh",
    },
  },
});

/**
 * A full page that is not the map (the product page, the privacy policy)
 * carries this attribute on its scrolling container. The document then
 * scrolls as any web page does, so Space, Page Down and the arrow keys scroll
 * it from the first key press, with nothing focused. A browser without `:has()`
 * keeps the fixed document, and the container scrolls itself as before.
 */
export const DOCUMENT_SCROLL_ATTRIBUTE = "data-document-scroll";

const SCROLLING_DOCUMENT = `:root:has([${DOCUMENT_SCROLL_ATTRIBUTE}])`;

globalStyle(`${SCROLLING_DOCUMENT}, ${SCROLLING_DOCUMENT} body`, {
  position: "static",
  height: "auto",
  overflow: "visible",
  overscrollBehavior: "auto",
});

// The container is still a scroll container with nothing to scroll, and the
// wheel reaches it first: its own `overscroll-behavior: contain` would stop the
// wheel there instead of passing it on to the document.
globalStyle(`${SCROLLING_DOCUMENT} [${DOCUMENT_SCROLL_ATTRIBUTE}]`, {
  overscrollBehavior: "auto",
});

globalStyle("html", {
  colorScheme: "light",
  backgroundColor: tokens.colour.pageBackground,
  WebkitTextSizeAdjust: "100%",
  textSizeAdjust: "100%",
  // Pinch zoom stays available; this only removes the double-tap delay. The
  // map region sets its own `touch-action: none` and handles gestures itself.
  touchAction: "manipulation",
  WebkitTapHighlightColor: "transparent",
  scrollbarColor: `${tokens.colour.textMuted} transparent`,
  "@media": {
    "(forced-colors: active)": {
      scrollbarColor: "auto",
    },
  },
});

globalStyle(DARK, {
  colorScheme: "dark",
});

globalStyle(NO_SCRIPT, {
  "@media": {
    "(prefers-color-scheme: dark)": {
      colorScheme: "dark",
    },
  },
});

globalStyle("body", {
  fontFamily: tokens.type.family,
  fontSize: tokens.type.body.size,
  lineHeight: tokens.type.body.lineHeight,
  letterSpacing: tokens.type.body.tracking,
  fontWeight: tokens.type.weight.regular,
  color: tokens.colour.text,
  backgroundColor: tokens.colour.pageBackground,
  WebkitFontSmoothing: "antialiased",
  MozOsxFontSmoothing: "grayscale",
});

// Flex and grid children of the page and of the chrome may shrink below
// their content, so long text wraps or truncates instead of widening a slot.
globalStyle(":where(body > *, [data-chrome-root] > *)", {
  minWidth: 0,
});

globalStyle("::selection", {
  backgroundColor: tokens.colour.accentTint,
  color: tokens.colour.text,
});

// The default ring for anything a component has not styled. `:where` keeps
// it at zero specificity, so every component's own focus style wins. Only the
// outline is set: components that move the ring elsewhere (the search pill
// rings the pill, not its input) clear the outline, and an inner shadow here
// would survive and draw a second ring.
globalStyle(":where(:focus-visible)", {
  outline: focusRingStyle.outline,
  outlineOffset: focusRingStyle.outlineOffset,
});
