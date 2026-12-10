// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { type ThemeName, tokenValues } from "@mapcairn/theme";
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
/** The tick inside a check badge, relative to the badge's centre. */
const TICK = "M-4 0 L-1 3 L4 -3";
/** The distance the proposal's label shows: a sample figure. */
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

/** A selected area: its tint, a dashed outline on a halo and a check badge. */
function selectedArea(): SVGElement {
  const { x, y, width, height } = SELECTED_AREA;
  const box = { x, y, width, height };
  return svgElement(
    "g",
    undefined,
    {},
    svgElement("rect", identity.selectionFill, box),
    svgElement("rect", identity.halo, box),
    svgElement("rect", identity.selectionLine, box),
    svgElement(
      "g",
      undefined,
      { transform: `translate(${x + width} ${y})` },
      svgElement("circle", identity.selectionBadge, { r: BADGE_RADIUS }),
      svgElement("path", identity.selectionCheck, { d: TICK }),
    ),
  );
}

/** A route: its casing, its line and lettered stops at each end. */
function route(): SVGElement {
  const line = points(ROUTE);
  const [start, , , end] = ROUTE;
  const ends = [start, end] as const;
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

/** Every basemap area as `basemap area` and its colour. */
function areas(): readonly (readonly [string, string])[] {
  return Object.entries(tokenValues.basemapAreas).flatMap(([basemap, fills]) =>
    Object.entries(fills).map(
      ([area, colour]) => [`${basemap} ${area}`, colour] as const,
    ),
  );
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
      make(
        "span",
        identity.rowProposed,
        "Selected row, proposed",
        make("span", identity.rowMuted, "Secondary text"),
      ),
      make("span", identity.link, "Link text"),
    ),
  );
}

/** A band for one theme: the accent split, then every basemap area as a tile. */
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
    "The proposed map roles and the split accent, in both themes over the area colours of each basemap: magenta for what you draw (round vertices), amber for what you measure (dashed, square vertices, a label), blue for what is selected (dashes and a badge) and for the route (a casing and lettered stops).",
    section("Roles", rolesTable()),
    ...THEMES.map(themeSection),
  );
}
