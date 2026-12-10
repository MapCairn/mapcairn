// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import {
  FAKE_VECTOR_BASEMAP,
  FakeMapAdapter,
  type LayerFeature,
  type LayerGeometry,
  type MapProjection,
  SAMPLE_FEED_LAYER,
  samplePoint,
  type ViewState,
} from "@mapcairn/core";
import { contrastRatio, type ThemeName, tokenValues } from "@mapcairn/theme";
import { render } from "lit";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { overlayPlacement } from "../host/overlays/geometry";
import type { OverlayDrawing } from "../host/overlays/overlayTemplates";
import type { SelectedEntry } from "./selectionResolve";
import {
  selectionHighlightsTemplate,
  selectionMarkerTemplate,
} from "./selectionTemplates";

/** The numbers the template documents: how many features and how many vertices of each outline. */
const MAX_HIGHLIGHTED_FEATURES = 200;
const HIGHLIGHT_OUTLINE_POINTS = 100;

const VIEW: ViewState = { center: { lat: 10, lng: 20 }, zoom: 6, bearing: 0 };
const LAYER = SAMPLE_FEED_LAYER;

function featureOf(id: string, geometry: LayerGeometry): LayerFeature {
  return { id, geometry, fields: { id, title: id } };
}

function shown(id: string, geometry: LayerGeometry): SelectedEntry {
  return {
    status: "shown",
    ref: { layerId: LAYER.id, featureId: id },
    definition: LAYER,
    feature: featureOf(id, geometry),
  };
}

const RING: LayerGeometry = {
  type: "Polygon",
  coordinates: [
    [
      [20, 10],
      [21, 10],
      [20.5, 11],
      [20, 10],
    ],
  ],
};
const POINT = shown("p", samplePoint("p", {}, [20, 10]).geometry);
const POLYGON = shown("poly", RING);
const LINE = shown("line", {
  type: "LineString",
  coordinates: [
    [19, 9],
    [20, 9.5],
  ],
});

beforeEach(() => {
  // jsdom has no layout, so the fake map would be zero pixels wide and see nothing.
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue(
    new DOMRect(0, 0, 800, 600),
  );
});

afterEach(() => {
  vi.restoreAllMocks();
});

async function mapOf(
  projection: MapProjection = "flat",
  view: ViewState = VIEW,
) {
  const adapter = new FakeMapAdapter();
  await adapter.mount(document.createElement("div"), {
    view,
    basemap: FAKE_VECTOR_BASEMAP,
    reducedMotion: true,
    projection,
  });
  return {
    adapter,
    placement: overlayPlacement(adapter, view, projection),
  };
}

function draw(template: OverlayDrawing): SVGSVGElement {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  render(template, svg);
  return svg;
}

async function highlights(
  entries: readonly SelectedEntry[],
  projection: MapProjection = "flat",
) {
  const { adapter, placement } = await mapOf(projection);
  return draw(
    selectionHighlightsTemplate(placement, adapter.getBounds(), entries),
  );
}

const marks = (svg: SVGSVGElement) => [
  ...svg.querySelectorAll('[data-testid="selection-highlight"]'),
];
const badgesIn = (mark: Element) =>
  mark.querySelectorAll('[data-part="badge"]');

describe("selectionHighlightsTemplate", () => {
  it("draws an empty group for an empty selection", async () => {
    const svg = await highlights([]);
    expect(svg.querySelector('[data-testid="selection-highlights"]')).not.toBe(
      null,
    );
    expect(marks(svg)).toHaveLength(0);
  });

  it("gives a point a ring and a check badge", async () => {
    const svg = await highlights([POINT]);
    const [mark] = marks(svg);
    expect(marks(svg)).toHaveLength(1);
    expect(mark?.getAttribute("data-kind")).toBe("point");
    expect(mark?.querySelectorAll('[data-part="ring"]')).toHaveLength(1);
    expect(badgesIn(mark as Element)).toHaveLength(1);
  });

  it.each([POLYGON, LINE])(
    "gives each of a polygon and a line a dashed outline on a halo and one badge",
    async (entry) => {
      const [mark] = marks(await highlights([entry]));
      expect(mark?.getAttribute("data-kind")).toBe("outline");
      expect(
        mark?.querySelectorAll('[data-part="halo"]').length,
      ).toBeGreaterThan(0);
      expect(
        mark?.querySelectorAll('[data-part="outline"]').length,
      ).toBeGreaterThan(0);
      expect(badgesIn(mark as Element)).toHaveLength(1);
    },
  );

  it("tints the inside of a selected area seen whole, and never a line", async () => {
    const tinted = (mark: Element | undefined) =>
      mark?.querySelectorAll('[data-part="outline"][class*="highlightArea"]') ??
      [];
    expect(tinted(marks(await highlights([POLYGON]))[0])).toHaveLength(1);
    expect(tinted(marks(await highlights([LINE]))[0])).toHaveLength(0);
  });

  it("puts the badge of an outline on the vertex nearest the view centre", async () => {
    const { adapter, placement } = await mapOf();
    const svg = draw(
      selectionHighlightsTemplate(placement, adapter.getBounds(), [POLYGON]),
    );
    const centre = adapter.project(VIEW.center);
    const badge = badgesIn(marks(svg)[0] as Element)[0] as Element;
    const [, x, y] = /translate\(([-\d.]+) ([-\d.]+)\)/.exec(
      badge.getAttribute("transform") ?? "",
    ) as RegExpExecArray;
    const vertices = [
      [20, 10],
      [21, 10],
      [20.5, 11],
    ].map(([lng, lat]) =>
      adapter.project({ lat: lat as number, lng: lng as number }),
    );
    const distance = (p: { x: number; y: number }) =>
      Math.hypot(p.x - centre.x, p.y - centre.y);
    expect(distance({ x: Number(x), y: Number(y) })).toBeCloseTo(
      Math.min(...vertices.map(distance)),
      0,
    );
  });

  it("leaves out references that are not shown", async () => {
    const svg = await highlights([
      { status: "not-shown", ref: { layerId: "gone", featureId: "x" } },
      POINT,
    ]);
    expect(marks(svg)).toHaveLength(1);
  });

  it("leaves out a feature whose box is out of view", async () => {
    const svg = await highlights([
      shown("far", samplePoint("far", {}, [-120, -40]).geometry),
      POINT,
    ]);
    expect(marks(svg)).toHaveLength(1);
  });

  it("draws a box that crosses the antimeridian when the view does", async () => {
    const view = { center: { lat: 0, lng: 179.9 }, zoom: 6, bearing: 0 };
    const { placement } = await mapOf("flat", view);
    // A real engine gives the short form, with its east past 180; the fake wraps both edges.
    const bounds = { west: 171.2, south: -7, east: 188.6, north: 7 };
    const svg = draw(
      selectionHighlightsTemplate(placement, bounds, [
        shown("fiji", samplePoint("fiji", {}, [-179.9, 0]).geometry),
      ]),
    );
    expect(marks(svg)).toHaveLength(1);
  });

  it("works out bounds and outlines once for a feature, not again as the map moves", async () => {
    // Preparing a feature reads its geometry; placing it again does not.
    let geometryReads = 0;
    const feature = featureOf("fresh", RING);
    const counted: LayerFeature = {
      ...feature,
      get geometry() {
        geometryReads += 1;
        return RING;
      },
    };
    const fresh: SelectedEntry = {
      status: "shown",
      ref: { layerId: LAYER.id, featureId: "fresh" },
      definition: LAYER,
      feature: counted,
    };
    const first = await mapOf();
    expect(
      marks(
        draw(
          selectionHighlightsTemplate(
            first.placement,
            first.adapter.getBounds(),
            [fresh],
          ),
        ),
      ),
    ).toHaveLength(1);
    const before = geometryReads;
    expect(before).toBeGreaterThan(1);
    const moved = await mapOf("flat", {
      center: { lat: 10.4, lng: 20.4 },
      zoom: 7,
      bearing: 0,
    });
    expect(
      marks(
        draw(
          selectionHighlightsTemplate(
            moved.placement,
            moved.adapter.getBounds(),
            [fresh],
          ),
        ),
      ),
    ).toHaveLength(1);
    // Only the check of whether it is a point reads it, once for each draw.
    expect(geometryReads).toBe(before + 1);
  });

  it("draws nothing for a feature beyond the horizon of a globe, and a feature on the near side", async () => {
    const far = await highlights(
      [shown("far", samplePoint("far", {}, [-160, -10]).geometry)],
      "globe",
    );
    expect(marks(far)).toHaveLength(0);
    expect(marks(await highlights([POINT], "globe"))).toHaveLength(1);
  });

  describe("with 200 polygons", () => {
    /** A polygon of many vertices, so thinning shows in the node count. */
    function crowded(id: string, index: number): SelectedEntry {
      const lng = 19 + (index % 20) * 0.1;
      const lat = 9 + Math.floor(index / 20) * 0.1;
      const ring = Array.from({ length: 1000 }, (_, step) => {
        const angle = (step / 1000) * 2 * Math.PI;
        return [lng + Math.cos(angle) * 0.02, lat + Math.sin(angle) * 0.02] as [
          number,
          number,
        ];
      });
      return shown(id, {
        type: "Polygon",
        coordinates: [[...ring, ring[0] as [number, number]]],
      });
    }
    const many = (count: number) =>
      Array.from({ length: count }, (_, index) => crowded(`c${index}`, index));

    it("renders a bounded number of nodes, each outline thinned", async () => {
      const svg = await highlights(many(200));
      expect(marks(svg)).toHaveLength(200);
      const points = [...svg.querySelectorAll("polygon")].map(
        (el) => (el.getAttribute("points") ?? "").split(" ").length,
      );
      expect(Math.max(...points)).toBeLessThanOrEqual(HIGHLIGHT_OUTLINE_POINTS);
      // Each mark is a group holding a halo, an outline and a badge group of
      // two nodes, so the whole count is fixed by the feature count.
      const perFeature = 1 + 2 + 3;
      expect(svg.querySelectorAll("*").length).toBeLessThanOrEqual(
        200 * perFeature + 10,
      );
    });

    it("draws no more than the cap when more are selected", async () => {
      const svg = await highlights(many(MAX_HIGHLIGHTED_FEATURES + 30));
      expect(marks(svg)).toHaveLength(MAX_HIGHLIGHTED_FEATURES);
    });
  });
});

describe("selectionMarkerTemplate", () => {
  const marker = (svg: SVGSVGElement) =>
    svg.querySelector('[data-testid="selection-marker"]');

  it("rings a point at its projected place", async () => {
    const { adapter } = await mapOf();
    const svg = draw(
      selectionMarkerTemplate(
        adapter,
        featureOf("p", { type: "Point", coordinates: [20.5, 10.5] }),
      ),
    );
    const { x, y } = adapter.project({ lat: 10.5, lng: 20.5 });
    expect(marker(svg)?.getAttribute("transform")).toBe(
      `translate(${Math.round(x * 100) / 100} ${Math.round(y * 100) / 100})`,
    );
    const circles = marker(svg)?.querySelectorAll("circle") ?? [];
    expect(circles).toHaveLength(2);
    expect(circles[0]?.getAttribute("r")).toBe("16");
    expect(circles[0]?.getAttribute("class")).not.toBe(
      circles[1]?.getAttribute("class"),
    );
  });

  it("outlines a polygon as a closed path on a halo, and a line as an open one", async () => {
    const { adapter } = await mapOf();
    const area = marker(
      draw(selectionMarkerTemplate(adapter, featureOf("a", RING))),
    );
    const [halo, ring] = [...(area?.querySelectorAll("path") ?? [])];
    expect(area?.querySelector("circle")).toBeNull();
    expect(halo?.getAttribute("d")).toBe(ring?.getAttribute("d"));
    expect(halo?.getAttribute("d")).toMatch(/^M[\d.,-]+( L[\d.,-]+)+ Z$/);
    const line = marker(
      draw(
        selectionMarkerTemplate(
          adapter,
          featureOf("l", {
            type: "LineString",
            coordinates: [
              [19, 9],
              [20, 9.5],
            ],
          }),
        ),
      ),
    );
    expect(line?.querySelector("path")?.getAttribute("d")).not.toContain("Z");
  });

  it("tints the inside of the open card's area, and never a line", async () => {
    const { adapter } = await mapOf();
    const tinted = (geometry: LayerGeometry) =>
      marker(
        draw(selectionMarkerTemplate(adapter, featureOf("f", geometry))),
      )?.querySelectorAll('[class*="selectionArea"]') ?? [];
    expect(tinted(RING)).toHaveLength(1);
    expect(
      tinted({
        type: "LineString",
        coordinates: [
          [19, 9],
          [20, 9.5],
        ],
      }),
    ).toHaveLength(0);
  });

  it("draws nothing for a point or an outline with a vertex on the far side of a globe", async () => {
    const { adapter } = await mapOf("globe");
    const far: LayerGeometry = { type: "Point", coordinates: [-160, -10] };
    expect(
      draw(selectionMarkerTemplate(adapter, featureOf("p", far)))
        .childElementCount,
    ).toBe(0);
    const reaching: LayerGeometry = {
      type: "LineString",
      coordinates: [
        [20, 10],
        [-160, -10],
      ],
    };
    expect(
      draw(selectionMarkerTemplate(adapter, featureOf("l", reaching)))
        .childElementCount,
    ).toBe(0);
  });
});

describe("the highlight colours", () => {
  // The ring and the dashes are the selection colour drawn on the halo; the
  // badge disc is the selection colour with a halo edge; its tick is the halo
  // colour on the disc. Each pair clears 3:1 (the non-text minimum) in both
  // themes.
  it.each<ThemeName>(["light", "dark"])(
    "keep the ring, the badge disc and its tick clear of what they sit on in the %s theme",
    (theme) => {
      const { mapSelection, mapHalo } = tokenValues.themeValues[theme].colour;
      const pairs = {
        ringOnHalo: contrastRatio(mapSelection, mapHalo),
        discEdgeAgainstDisc: contrastRatio(mapHalo, mapSelection),
        tickOnDisc: contrastRatio(mapHalo, mapSelection),
      };
      for (const [name, ratio] of Object.entries(pairs)) {
        expect(ratio, name).toBeGreaterThanOrEqual(3);
      }
    },
  );
});
