// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { type ThemeName, tokenValues } from "@mapcairn/theme";
// Internal to the theme package and not exported, so it is imported by path.
import { basemapAreas } from "../../../theme/src/basemapAreas";
import * as styles from "./Foundations.css";
import * as identity from "./Identity.css";
import { dataTable, make, page, sample, section } from "./page";

const SVG_NS = "http://www.w3.org/2000/svg";

/** The drawing area of a tile, in SVG user units. */
const TILE_WIDTH = 240;
const TILE_HEIGHT = 156;

/** Radii of a vertex handle, a selected vertex, a route stop and a badge. */
const VERTEX_RADIUS = 5;
const SELECTED_VERTEX_RADIUS = 7;
const STOP_RADIUS = 10;
const BADGE_RADIUS = 8;
/** Side of a measure vertex's square. */
const MEASURE_VERTEX_SIDE = 9;
/** Size of the distance label's pill. */
const LABEL_WIDTH = 64;
const LABEL_HEIGHT = 22;

/** A rectangle in tile units. */
interface Box {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

/** A line through points, in tile units. */
type Path = readonly (readonly [number, number])[];

/** The shapes each tile draws, in tile units. */
const DRAWN_SHAPE = [
  [20, 24],
  [84, 16],
  [96, 64],
  [30, 74],
] as const;
const SELECTED_AREA = { x: 150, y: 16, width: 64, height: 42 } as const;
const ROUTE = [
  [22, 132],
  [60, 112],
  [96, 124],
  [118, 100],
] as const;
const MEASURE = [
  [136, 132],
  [176, 92],
  [222, 116],
] as const;
const LABEL_CENTRE = [196, 140] as const;
/** The selection scene: a route with a selected area across it, a selected route and a hovered area. */
const CROSSED_ROUTE: Path = [
  [16, 60],
  [70, 44],
  [128, 64],
];
const AREA_ACROSS_ROUTE: Box = { x: 52, y: 26, width: 44, height: 40 };
const SELECTED_ROUTE: Path = [
  [16, 128],
  [80, 108],
  [140, 126],
];
/** How far the selected route's dashed outline sits above the route. */
const SELECTED_ROUTE_OFFSET = 12;
const HOVERED_AREA: Box = { x: 166, y: 40, width: 56, height: 64 };
/** The issue that holds the decision record and the colour-vision check. */
const DECISION_ISSUE = "https://github.com/MapCairn/mapcairn/issues/1552";
/** The tick inside a check badge, relative to the badge's centre. */
const TICK = "M-4 0 L-1 3 L4 -3";
/** The box the tick is drawn in when it stands alone, centred on the origin. */
const CHECK_VIEW_BOX = "-6 -6 12 12";
/**
 * The distance the proposal's label shows: a sample figure, in English only.
 * A tool that draws the label formats it through the message catalogue, so
 * Afrikaans shows a decimal comma.
 */
const SAMPLE_DISTANCE = "1.24 km";

/** The themes in the order the page shows them. */
const THEMES: readonly ThemeName[] = ["light", "dark"];

/** Makes an SVG element with a class and attributes. */
function svgElement(
  tag: string,
  className: string | undefined,
  attributes: Readonly<Record<string, string | number>>,
  ...children: readonly (SVGElement | string)[]
): SVGElement {
  const element = document.createElementNS(SVG_NS, tag);
  if (className !== undefined) {
    element.setAttribute("class", className);
  }
  for (const [name, value] of Object.entries(attributes)) {
    element.setAttribute(name, String(value));
  }
  element.append(...children);
  return element;
}

/** The `points` of a polyline or polygon. */
function points(path: readonly (readonly [number, number])[]): string {
  return path.map(([x, y]) => `${x},${y}`).join(" ");
}

/** A drawn area: its fill and line on a halo, round vertices, one selected. */
function drawnShape(): SVGElement {
  const outline = points(DRAWN_SHAPE);
  const vertices = DRAWN_SHAPE.map(([cx, cy], index) =>
    index === 0
      ? svgElement("circle", identity.drawVertexSelected, {
          cx,
          cy,
          r: SELECTED_VERTEX_RADIUS,
        })
      : svgElement("circle", identity.drawVertex, { cx, cy, r: VERTEX_RADIUS }),
  );
  return svgElement(
    "g",
    undefined,
    {},
    svgElement("polygon", identity.drawFill, { points: outline }),
    svgElement("polygon", identity.halo, { points: outline }),
    svgElement("polygon", identity.drawLine, { points: outline }),
    ...vertices,
  );
}

/** A check badge centred on a point: the mark that says "selected" beside the dashes. */
function badge(x: number, y: number): SVGElement {
  return svgElement(
    "g",
    undefined,
    { transform: `translate(${x} ${y})` },
    svgElement("circle", identity.selectionBadge, { r: BADGE_RADIUS }),
    svgElement("path", identity.selectionCheck, { d: TICK }),
  );
}

/** A selected area: its tint, a dashed outline on a halo and a check badge. */
function selectedArea(area: Box = SELECTED_AREA): SVGElement {
  const { x, y, width, height } = area;
  const box = { x, y, width, height };
  return svgElement(
    "g",
    undefined,
    {},
    svgElement("rect", identity.selectionFill, box),
    svgElement("rect", identity.halo, box),
    svgElement("rect", identity.selectionLine, box),
    badge(x + width, y),
  );
}

/** A hovered area: the tint and a thin solid outline, with no dashes and no badge. */
function hoveredArea(area: Box): SVGElement {
  const { x, y, width, height } = area;
  const box = { x, y, width, height };
  return svgElement(
    "g",
    undefined,
    {},
    svgElement("rect", identity.selectionFill, box),
    svgElement("rect", identity.hoverHalo, box),
    svgElement("rect", identity.hoverLine, box),
  );
}

/** A route: its casing, its line and lettered stops at each end. */
function route(path: Path = ROUTE): SVGElement {
  const line = points(path);
  const start = path[0];
  const end = path[path.length - 1];
  const ends = start && end ? ([start, end] as const) : [];
  const stops = ends.map(([cx, cy], index) =>
    svgElement(
      "g",
      undefined,
      { transform: `translate(${cx} ${cy})` },
      svgElement("circle", identity.stopDisc, { r: STOP_RADIUS }),
      svgElement("text", identity.stopLetter, {}, index === 0 ? "A" : "B"),
    ),
  );
  return svgElement(
    "g",
    undefined,
    {},
    svgElement("polyline", identity.routeCasing, { points: line }),
    svgElement("polyline", identity.routeLine, { points: line }),
    ...stops,
  );
}

/** A measurement in the proposed ink: a dashed line, square vertices and its label. */
function measurement(theme: ThemeName): SVGElement {
  const ink = tokenValues.mapInk.measure[theme];
  const line = points(MEASURE);
  const dashed = svgElement("polyline", identity.measureLine, { points: line });
  dashed.style.stroke = ink;
  const vertices = MEASURE.map(([cx, cy]) => {
    const square = svgElement("rect", identity.measureVertex, {
      x: cx - MEASURE_VERTEX_SIDE / 2,
      y: cy - MEASURE_VERTEX_SIDE / 2,
      width: MEASURE_VERTEX_SIDE,
      height: MEASURE_VERTEX_SIDE,
    });
    square.style.stroke = ink;
    return square;
  });
  const [labelX, labelY] = LABEL_CENTRE;
  const pill = svgElement("rect", identity.measureLabel, {
    x: labelX - LABEL_WIDTH / 2,
    y: labelY - LABEL_HEIGHT / 2,
    width: LABEL_WIDTH,
    height: LABEL_HEIGHT,
    rx: LABEL_HEIGHT / 2,
  });
  pill.style.fill = ink;
  return svgElement(
    "g",
    undefined,
    {},
    svgElement("polyline", identity.halo, { points: line }),
    dashed,
    ...vertices,
    pill,
    svgElement(
      "text",
      identity.measureLabelText,
      { x: labelX, y: labelY },
      SAMPLE_DISTANCE,
    ),
  );
}

/** One tile: a basemap area with every proposed role drawn on it, and its name. */
function tile(theme: ThemeName, name: string, colour: string): HTMLElement {
  const art = svgElement(
    "svg",
    identity.tileArt,
    {
      viewBox: `0 0 ${TILE_WIDTH} ${TILE_HEIGHT}`,
      "aria-hidden": "true",
      focusable: "false",
    },
    drawnShape(),
    selectedArea(),
    route(),
    measurement(theme),
  );
  art.style.backgroundColor = colour;
  return make(
    "li",
    undefined,
    make(
      "figure",
      identity.tile,
      art,
      make("figcaption", undefined, `${name} (${colour})`),
    ),
  );
}

/** A selected route: the route, with a dashed outline on a halo above it and a badge. */
function selectedRoute(): SVGElement {
  const outline: Path = SELECTED_ROUTE.map(([x, y]) => [
    x,
    y - SELECTED_ROUTE_OFFSET,
  ]);
  const line = points(outline);
  // The badge sits on the outline's middle vertex, clear of the stops at the ends.
  const [badgeX, badgeY] = outline[1] ?? [0, 0];
  return svgElement(
    "g",
    undefined,
    {},
    route(SELECTED_ROUTE),
    svgElement("polyline", identity.halo, { points: line }),
    svgElement("polyline", identity.selectionLine, { points: line }),
    badge(badgeX, badgeY),
  );
}

/** The basemap areas the selection scene is drawn over: the light and dark defaults' land, and the water that is hardest for a light ink. */
const SELECTION_AREAS: readonly (readonly [string, string])[] = [
  ["bright land", basemapAreas.bright.land],
  ["liberty water", basemapAreas.liberty.water],
  ["fiord land", basemapAreas.fiord.land],
  ["dark land", basemapAreas.dark.land],
];

/** One tile of the selection scene: shape, not hue, tells selection from the route. */
function selectionTile(name: string, colour: string): HTMLElement {
  const art = svgElement(
    "svg",
    identity.tileArt,
    {
      viewBox: `0 0 ${TILE_WIDTH} ${TILE_HEIGHT}`,
      "aria-hidden": "true",
      focusable: "false",
    },
    route(CROSSED_ROUTE),
    selectedArea(AREA_ACROSS_ROUTE),
    selectedRoute(),
    hoveredArea(HOVERED_AREA),
  );
  art.style.backgroundColor = colour;
  return make(
    "li",
    undefined,
    make(
      "figure",
      identity.tile,
      art,
      make(
        "figcaption",
        undefined,
        `${name} (${colour}): a selected area across a route, a selected route and a hovered area`,
      ),
    ),
  );
}

/** Every basemap area as `basemap area` and its colour. */
function areas(): readonly (readonly [string, string])[] {
  return Object.entries(basemapAreas).flatMap(([basemap, fills]) =>
    Object.entries(fills).map(
      ([area, colour]) => [`${basemap} ${area}`, colour] as const,
    ),
  );
}

/**
 * The proposed selected row: its tint, an accent edge and a check, so the
 * selection does not rest on a tint that stands only 1.18:1 off the dark
 * surface.
 */
function proposedRow(): HTMLElement {
  const check = svgElement(
    "svg",
    identity.rowCheck,
    { viewBox: CHECK_VIEW_BOX, "aria-hidden": "true", focusable: "false" },
    svgElement("path", undefined, { d: TICK }),
  );
  check.dataset.check = "";
  const row = make(
    "span",
    identity.rowProposed,
    make(
      "span",
      identity.rowText,
      "Selected row, proposed",
      make("span", identity.rowMuted, "Secondary text"),
    ),
    check,
  );
  row.dataset.sampleRow = "proposed";
  return row;
}

/** The chrome samples of the accent split: the current role beside the proposed one. */
function accentSplit(): HTMLElement {
  return make(
    "div",
    identity.chromeSurface,
    make(
      "div",
      identity.chromeRow,
      make("span", identity.fillNow, "Filled now"),
      make("span", identity.fillProposed, "Filled, proposed"),
      make(
        "span",
        identity.rowNow,
        "Selected row now",
        make("span", identity.rowMuted, "Secondary text"),
      ),
      proposedRow(),
      make("span", identity.link, "Link text"),
    ),
  );
}

/** The selection scene over a few areas, as a list of tiles. */
function selectionScene(): HTMLElement {
  const list = make(
    "ul",
    identity.tiles,
    ...SELECTION_AREAS.map(([name, colour]) => selectionTile(name, colour)),
  );
  list.dataset.scene = "selection";
  return list;
}

/** A band for one theme: the accent split, every basemap area as a tile, then the selection scene. */
function themeSection(theme: ThemeName): HTMLElement {
  const band = make(
    "div",
    styles.band,
    accentSplit(),
    make(
      "ul",
      identity.tiles,
      ...areas().map(([name, colour]) => tile(theme, name, colour)),
    ),
    selectionScene(),
  );
  band.dataset.theme = theme;
  return section(theme === "light" ? "Light theme" : "Dark theme", band);
}

/** A colour as a swatch beside its value. */
function swatch(colour: string): HTMLElement {
  const block = sample(styles.swatch);
  block.style.backgroundColor = colour;
  return make("span", undefined, block, ` ${colour}`);
}

/** The proposed roles: name, light and dark values, and what each is for. */
const ROLE_ROWS: readonly (readonly [
  string,
  keyof tokenValues.ColourRoles,
  string,
])[] = [
  ["mapDrawLine", "mapDrawLine", "A drawn shape's line, point and vertex edge"],
  ["mapDrawFill", "mapDrawFill", "A drawn area's fill"],
  [
    "mapSelection",
    "mapSelection",
    "Selected or hovered feature: ring, dashes, badge",
  ],
  ["mapSelectionFill", "mapSelectionFill", "Selected or hovered area's tint"],
  ["mapRoute", "mapRoute", "A route's line"],
  ["mapRouteCasing", "mapRouteCasing", "The casing under a route"],
  ["accentFill", "accentFill", "A filled control's background"],
  ["selectedRow", "selectedRow", "A selected list row's background"],
];

/** The table of proposed roles, with the measure ink, which is not a role yet. */
function rolesTable(): HTMLElement {
  const values = tokenValues.themeValues;
  return dataTable({
    caption: "Proposed roles",
    headers: ["Role", "Light", "Dark", "Used for"],
    rows: [
      ...ROLE_ROWS.map(([name, role, use]) => [
        name,
        swatch(values.light.colour[role]),
        swatch(values.dark.colour[role]),
        use,
      ]),
      [
        "mapInk.measure",
        swatch(tokenValues.mapInk.measure.light),
        swatch(tokenValues.mapInk.measure.dark),
        "The measure line and its label, from phase 2",
      ],
    ],
  });
}

/** The identity proposal: the new roles in both themes over every basemap area. */
export function identityPage(): HTMLElement {
  return page(
    "Identity (proposal)",
    "The proposed map roles and the split accent, in both themes, over the area colours of each basemap.",
    section(
      "How to read it",
      make(
        "ul",
        undefined,
        make("li", undefined, "Magenta is what you draw: round vertices."),
        make(
          "li",
          undefined,
          "Amber is what you measure: dashes, square vertices and a label.",
        ),
        make(
          "li",
          undefined,
          "Blue is what is selected and the route. Shape tells them apart: a selection has dashes and a check badge, a route has a casing and lettered stops, and a hovered area has a tint and a thin solid outline.",
        ),
        make(
          "li",
          undefined,
          "The colour-vision check, including magenta against the danger red, is in ",
          issueLink(),
          ".",
        ),
      ),
    ),
    section("Roles", rolesTable()),
    ...THEMES.map(themeSection),
  );
}

/** The link to the decision record. */
function issueLink(): HTMLAnchorElement {
  const link = make("a", identity.link, "the decision record on issue 1552");
  link.href = DECISION_ISSUE;
  return link;
}
