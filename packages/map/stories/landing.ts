// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
/**
 * What the landing page says and links to. Plain data, with no styles, so a
 * test can check every link without loading the page's CSS.
 */

/** The id of the landing story: the first entry of the sorted index. */
export const LANDING_ID = "introduction--workbench";

/** The name and the tagline the page opens with. */
export const HEADLINE = "MapCairn workbench";

/** The brand tagline. */
export const TAGLINE = "Mark the way.";

/** Two plain sentences on what the workbench is for. */
export const SUMMARY =
  "This workbench draws every part of the MapCairn map interface in every state, so you can review it in light and dark, in English and Afrikaans, and at the sizes people use. It needs no network and no map engine.";

/** A link into the workbench: the first story of one part, and what it shows. */
export interface StartLink {
  readonly label: string;
  readonly id: string;
  readonly note: string;
  /** `docs` for a guide page, which has no story; a story otherwise. */
  readonly view?: "docs";
}

/** Where to start, one link for each part of the sidebar. */
export const START_LINKS: readonly StartLink[] = [
  {
    label: "For designers",
    id: "guides-for-designers--docs",
    view: "docs",
    note: "What to open first, how to review a component and where the design tokens file is.",
  },
  {
    label: "Foundations",
    id: "foundations--colour",
    note: "Colour, focus, shape, spacing, type, layers, icons and motion, drawn from the design tokens.",
  },
  {
    label: "Map element",
    id: "map-element--chrome",
    note: "The whole map interface: chrome, sheet, tools and command palette.",
  },
  {
    label: "Tools",
    id: "tools-commands--palette",
    note: "Search, directions, drawing, locate me and the command palette, state by state.",
  },
  {
    label: "Panels",
    id: "panels-settings--settings",
    note: "Settings, layers, the pin card, the map key, credits, basemaps and export.",
  },
  {
    label: "Notices",
    id: "notices-banners-and-failures--offline",
    note: "Banners and failures: offline, a tile error, a basemap that will not load.",
  },
  {
    label: "Primitives",
    id: "primitives--icon-button",
    note: "Each small control in every state it has.",
  },
  {
    label: "Brand",
    id: "brand--logo",
    note: "The logo files at every size, and the logo and mascot directions that were explored.",
  },
] as const;

/** A story with the toolbar choices in its address, to show that one can be shared. */
export const SHARED_EXAMPLE = {
  label: "The command palette, in Afrikaans and dark",
  id: "tools-commands--palette",
  globals: { theme: "dark", locale: "af" },
} as const;

/** The toolbar controls, as a label and what it changes. */
export const TOOLBARS = [
  ["Theme", "light or dark"],
  ["Language", "English or Afrikaans, for the map element's text"],
  ["Text size", "100, 150 or 200 percent"],
  ["Direction", "left to right or right to left"],
  ["Motion", "as set, or reduced"],
  ["Viewport", "phone, tablet or desktop sizes"],
] as const;

/** The documents that hold the rules, as a label and an address. */
export const GUIDE_LINKS = [
  {
    label: "DESIGN.md: tokens, layout slots and accessibility contracts",
    href: "https://github.com/MapCairn/mapcairn/blob/main/DESIGN.md",
  },
  {
    label: "The documentation site: guides for using and extending the SDK",
    href: "https://docs.mapcairn.org",
  },
  {
    label: "The MapCairn repository on GitHub",
    href: "https://github.com/MapCairn/mapcairn",
  },
] as const;

/**
 * The address of a story, relative to the workbench root, so it works on the
 * hosted site and from a server on your own machine. Choices for the toolbars go in the
 * `globals` query, as Storybook writes them. A guide page opens with the
 * `docs` view.
 */
export function storyHref(
  id: string,
  globals: Readonly<Record<string, string>> = {},
  view: "story" | "docs" = "story",
): string {
  const choices = Object.entries(globals).map(
    ([key, value]) => `${key}:${value}`,
  );
  const suffix = choices.length > 0 ? `&globals=${choices.join(";")}` : "";
  return `./?path=/${view}/${id}${suffix}`;
}
