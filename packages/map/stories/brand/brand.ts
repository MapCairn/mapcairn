// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
/**
 * The brand pages: the decided logo from the files in `docs/brand`, and the
 * logo directions and mascot concepts that led to it, kept as history, from
 * `docs/brand/exploration`. Each is shown on light, dark and busy surfaces and
 * in one colour. Plain DOM, as the other stories are.
 */
import { type ThemeName, tokenValues } from "@mapcairn/theme";
import { make, page, section } from "../foundations/page";
import { DIRECTION_ART, LOGO_ART, MASCOT_ART, PREVIOUS_MARK } from "./assets";
import * as styles from "./Brand.css";
import {
  type ConceptNote,
  DECISION,
  DIRECTION_NOTES,
  MASCOT_NOTES,
} from "./concepts";

/** The sizes in pixels a mark is shown at. */
export const MARK_SIZES: readonly number[] = [16, 32, 64, 256];

/** The sizes in pixels a mascot is shown at. */
export const MASCOT_SIZES: readonly number[] = [64, 256];

/** The largest size at which a mark uses its small-size cut. */
export const SMALL_CUT_LIMIT = 32;

/** The widths in pixels a lockup is shown at. */
export const LOCKUP_WIDTHS: readonly number[] = [320, 140];

/** One backdrop a piece of artwork is shown on. */
export interface SurfaceSpec {
  /** The caption under the surface. */
  readonly label: string;
  /** The theme whose colours the surface takes. */
  readonly theme: ThemeName;
  /** Whether the surface carries roads and water behind the artwork. */
  readonly busy: boolean;
  /** Whether the artwork is drawn in the text colour alone. */
  readonly mono: boolean;
}

/** Every backdrop a logo is judged on, in the order the page lists them. */
export const SURFACES: readonly SurfaceSpec[] = [
  { label: "On light", theme: "light", busy: false, mono: false },
  { label: "On dark", theme: "dark", busy: false, mono: false },
  { label: "On a busy map, light", theme: "light", busy: true, mono: false },
  { label: "On a busy map, dark", theme: "dark", busy: true, mono: false },
  { label: "One colour, light", theme: "light", busy: false, mono: true },
  { label: "One colour, dark", theme: "dark", busy: false, mono: true },
];

/** The two plain backdrops a mascot is judged on. */
export const PLAIN_SURFACES: readonly SurfaceSpec[] = SURFACES.slice(0, 2);

/** The accent step each theme draws the stones in: the logo's blue. */
const STONE_STEP = { light: 600, dark: 300 } as const;

/** The custom properties a surface sets for its artwork, from the token values. */
export function surfaceColours(spec: SurfaceSpec): Record<string, string> {
  const { colour } = tokenValues.themeValues[spec.theme];
  const stone = spec.mono
    ? colour.text
    : tokenValues.accent[STONE_STEP[spec.theme]];
  return {
    [styles.VARS.stone]: stone,
    [styles.VARS.halo]: colour.pageBackground,
    [styles.VARS.ink]: colour.text,
    [styles.VARS.tint]: colour.accentTint,
    [styles.VARS.line]: colour.controlBoundary,
  };
}

/** The height a file's `viewBox` gives for a width, so a lockup keeps its shape. */
function heightFor(svg: SVGSVGElement, width: number): number {
  const [, , boxWidth = 1, boxHeight = 1] = (svg.getAttribute("viewBox") ?? "")
    .split(" ")
    .map(Number);
  return Math.round((width * boxHeight) / boxWidth);
}

/**
 * An SVG file as an element sized for the page. The file's own style block
 * and title are dropped: the surface paints the artwork through its classes
 * and names it, so the element is hidden from assistive technology.
 */
export function inlineSvg(raw: string, width: number): SVGSVGElement {
  const parsed = new DOMParser().parseFromString(raw, "image/svg+xml");
  const svg = document.importNode(parsed.documentElement, true);
  if (!(svg instanceof SVGSVGElement)) {
    throw new Error("The artwork file is not an SVG image.");
  }
  for (const node of svg.querySelectorAll(":scope > style, :scope > title")) {
    node.remove();
  }
  svg.setAttribute("width", String(width));
  svg.setAttribute("height", String(heightFor(svg, width)));
  svg.setAttribute("aria-hidden", "true");
  svg.setAttribute("focusable", "false");
  return svg;
}

/** A backdrop holding artwork, named by `label` as one image so it is read once. */
export function surfaceFor(
  spec: SurfaceSpec,
  label: string,
  ...art: readonly SVGSVGElement[]
): HTMLElement {
  const element = make(
    "div",
    spec.busy ? `${styles.surface} ${styles.busy}` : styles.surface,
    ...art,
  );
  for (const [property, value] of Object.entries(surfaceColours(spec))) {
    element.style.setProperty(property, value);
  }
  element.setAttribute("role", "img");
  element.setAttribute("aria-label", label);
  return element;
}

/** One cell: a surface, named with its surface and sizes, and the caption that says the same. */
function cellFor(
  spec: SurfaceSpec,
  name: string,
  sizes: string,
  ...art: readonly SVGSVGElement[]
): HTMLElement {
  return make(
    "figure",
    styles.cell,
    surfaceFor(spec, `${name}, ${spec.label.toLowerCase()}, ${sizes}`, ...art),
    make("figcaption", undefined, `${spec.label}, ${sizes}`),
  );
}

/** A list of cells that wraps. */
function cellList(...cells: readonly HTMLElement[]): HTMLElement {
  return make(
    "ul",
    styles.cells,
    ...cells.map((cell) => make("li", undefined, cell)),
  );
}

/** A concept's description and its assessment. */
function noteFor({ rationale, assessment }: ConceptNote): HTMLElement {
  return make(
    "div",
    styles.note,
    make("p", undefined, rationale),
    make("p", styles.assessment, assessment),
  );
}

/** A third-level heading inside a concept. */
function subheading(text: string): HTMLElement {
  return make("h3", styles.subheading, text);
}

/** Sizes as a list in words: "256", "64 and 256" or "16, 32 and 64". */
function joinSizes(sizes: readonly number[]): string {
  const last = sizes.at(-1);
  return sizes.length < 2
    ? String(last)
    : `${sizes.slice(0, -1).join(", ")} and ${last}`;
}

/** The pixel sizes as the caption lists them: "16, 32, 64 and 256 px". */
function sizesCaption(sizes: readonly number[]): string {
  return `${joinSizes(sizes)} px`;
}

/** The sizes of a mark's caption, naming the ones drawn with the small cut. */
function markSizesCaption(): string {
  const small = MARK_SIZES.filter((size) => size <= SMALL_CUT_LIMIT);
  const full = MARK_SIZES.filter((size) => size > SMALL_CUT_LIMIT);
  return `${sizesCaption(small)} (small cut), ${sizesCaption(full)}`;
}

/** The artwork of a logo direction at each size, using its small cut where it is small. */
function markSizes(art: {
  readonly mark: string;
  readonly small: string;
}): SVGSVGElement[] {
  return MARK_SIZES.map((size) =>
    inlineSvg(size <= SMALL_CUT_LIMIT ? art.small : art.mark, size),
  );
}

/** A logo direction: its note, the mark on every surface and the lockup. */
function directionSection(
  key: keyof typeof DIRECTION_ART,
  heading: string,
): HTMLElement {
  const art = DIRECTION_ART[key];
  const note = DIRECTION_NOTES[key];
  return section(
    heading,
    noteFor(note),
    subheading("Mark"),
    cellList(
      ...SURFACES.map((spec) =>
        cellFor(
          spec,
          `${note.name} mark`,
          markSizesCaption(),
          ...markSizes(art),
        ),
      ),
    ),
    subheading("Lockup with the name"),
    cellList(
      ...SURFACES.filter((spec) => !spec.busy).map((spec) =>
        cellFor(
          spec,
          `${note.name} lockup`,
          sizesCaption(LOCKUP_WIDTHS),
          ...LOCKUP_WIDTHS.map((width) => inlineSvg(art.lockup, width)),
        ),
      ),
    ),
  );
}

/** The name of the reference section that shows the previous mark. */
export const REFERENCE_HEADING = "Previous mark (history)";

/** The previous mark on every surface at every size, for comparison. */
function referenceSection(): HTMLElement {
  return section(
    REFERENCE_HEADING,
    make(
      "p",
      undefined,
      "The mark the project used before the exploration, drawn from the same file at each size, so the directions below can be judged against it.",
    ),
    cellList(
      ...SURFACES.map((spec) =>
        cellFor(
          spec,
          "Previous mark",
          sizesCaption(MARK_SIZES),
          ...MARK_SIZES.map((size) => inlineSvg(PREVIOUS_MARK, size)),
        ),
      ),
    ),
  );
}

/** The section headings of the decided logo page, in order. */
export const DECIDED_HEADINGS = [
  "Mark",
  "Lockups",
  "One colour and reversed",
] as const;

/** The widths in pixels the stacked lockup is shown at. */
const STACKED_WIDTHS: readonly number[] = [200, 100];

/** The width in pixels of a one-colour or reversed form. */
const MONO_WIDTH = 280;

/** The decided logo page: the production files at every size and on every surface. */
export function decidedPage(): HTMLElement {
  const [mark, lockups, mono] = DECIDED_HEADINGS;
  return page(
    "Brand: the cairn",
    `This page shows the MapCairn logo files at every size and on every surface. The mark is a cairn of four stones in a calm taper, with a thin stone that overhangs the one under it. At 16 and 32 pixels it uses a small cut of three heavier stones. ${DECISION} The files are in docs/brand, and the rules for using them are on the Brand page of the documentation site.`,
    section(
      mark,
      cellList(
        ...SURFACES.map((spec) =>
          cellFor(spec, "The mark", markSizesCaption(), ...markSizes(LOGO_ART)),
        ),
      ),
    ),
    section(
      lockups,
      cellList(
        ...PLAIN_SURFACES.flatMap((spec) => [
          cellFor(
            spec,
            "Primary lockup, the mark beside the name",
            sizesCaption(LOCKUP_WIDTHS),
            ...LOCKUP_WIDTHS.map((width) =>
              inlineSvg(LOGO_ART.lockup[spec.theme], width),
            ),
          ),
          cellFor(
            spec,
            "Stacked lockup, the mark above the name",
            sizesCaption(STACKED_WIDTHS),
            ...STACKED_WIDTHS.map((width) =>
              inlineSvg(LOGO_ART.stacked[spec.theme], width),
            ),
          ),
        ]),
      ),
    ),
    section(
      mono,
      make(
        "p",
        undefined,
        "The joints are cut out of these files, so they work on any background, including a photograph or the brand blue.",
      ),
      cellList(
        ...PLAIN_SURFACES.map((spec, index) =>
          cellFor(
            { ...spec, mono: true },
            index ? "Reversed, in white" : "One colour",
            `${MONO_WIDTH} px`,
            inlineSvg(
              index ? LOGO_ART.markReversed : LOGO_ART.markOneColour,
              64,
            ),
            inlineSvg(
              index ? LOGO_ART.lockupReversed : LOGO_ART.lockupOneColour,
              MONO_WIDTH,
            ),
          ),
        ),
      ),
    ),
  );
}

/** The logo directions page. */
export function logoPage(): HTMLElement {
  return page(
    "Brand history: logo directions",
    `This page keeps the three logo directions explored before the mark was chosen. Each is shown from 16 to 256 pixels on light, dark and busy map-like surfaces, in one colour and beside the name. ${DECISION}`,
    referenceSection(),
    directionSection("a", DIRECTION_NOTES.a.name),
    directionSection("b", DIRECTION_NOTES.b.name),
    directionSection("c", DIRECTION_NOTES.c.name),
  );
}

/** One mascot drawing on both plain surfaces at each mascot size. */
function mascotCells(name: string, raw: string): HTMLElement[] {
  return PLAIN_SURFACES.map((spec) =>
    cellFor(
      spec,
      name,
      sizesCaption(MASCOT_SIZES),
      ...MASCOT_SIZES.map((size) => inlineSvg(raw, size)),
    ),
  );
}

/** The mascots page. */
export function mascotPage(): HTMLElement {
  const { stoneling } = MASCOT_ART;
  return page(
    "Brand history: mascot concepts",
    `This page keeps the three mascot concepts explored from the cairn, each drawn from a few flat shapes with no text in the artwork. The product uses none of them. ${DECISION}`,
    section(
      MASCOT_NOTES.stoneling.name,
      noteFor(MASCOT_NOTES.stoneling),
      subheading("Neutral"),
      cellList(...mascotCells("Stoneling, neutral", stoneling.neutral)),
      subheading("Pointing the way"),
      cellList(
        ...mascotCells("Stoneling, pointing the way", stoneling.pointing),
      ),
      subheading("Lost or offline"),
      cellList(...mascotCells("Stoneling, lost or offline", stoneling.lost)),
    ),
    section(
      MASCOT_NOTES.waymarker.name,
      noteFor(MASCOT_NOTES.waymarker),
      cellList(...mascotCells("Waymarker", MASCOT_ART.waymarker)),
    ),
    section(
      MASCOT_NOTES.family.name,
      noteFor(MASCOT_NOTES.family),
      cellList(...mascotCells("Family", MASCOT_ART.family)),
    ),
  );
}
