// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import {
  type DrawSelection,
  type DrawShape,
  editHandlesFor,
  FAKE_VECTOR_BASEMAP,
  FakeMapAdapter,
  type LatLng,
  type MapProjection,
  type ViewState,
} from "@mapcairn/core";
import { render } from "lit";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { type DrawScene, drawTemplate } from "./drawTemplates";
import { overlayPlacement } from "./geometry";

const VIEW: ViewState = { center: { lat: 10, lng: 20 }, zoom: 6, bearing: 0 };
const p = (lng: number, lat: number): LatLng => ({ lat, lng });

const POLYGON: DrawShape = {
  id: "shape-1",
  kind: "polygon",
  label: "Polygon 1",
  vertices: [p(20, 10), p(21, 10), p(20.5, 11)],
  done: true,
};
const LINE: DrawShape = {
  id: "shape-2",
  kind: "line",
  label: "Line 1",
  vertices: [p(19, 9), p(20, 9.5)],
  done: true,
};
const POINT: DrawShape = {
  id: "shape-3",
  kind: "point",
  label: "Point 1",
  vertices: [p(19.5, 10.5)],
  done: true,
};
const CIRCLE: DrawShape = {
  id: "shape-4",
  kind: "circle",
  label: "Circle 1",
  vertices: [p(20, 10)],
  radiusMetres: 20_000,
  done: true,
};

beforeEach(() => {
  // jsdom has no layout, so the fake map would be zero pixels wide and see nothing.
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue(
    new DOMRect(0, 0, 800, 600),
  );
});

afterEach(() => {
  vi.restoreAllMocks();
});

/** Draws the scene the way the overlays element does, and returns what it drew. */
async function drawn(
  scene: Partial<DrawScene> & Pick<DrawScene, "shapes">,
  projection: MapProjection = "flat",
  testId?: string,
) {
  const adapter = new FakeMapAdapter();
  await adapter.mount(document.createElement("div"), {
    view: VIEW,
    basemap: FAKE_VECTOR_BASEMAP,
    reducedMotion: true,
    projection,
  });
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  render(
    drawTemplate(
      overlayPlacement(adapter, VIEW, projection),
      { selection: null, handles: [], hoveredHandle: null, ...scene },
      testId,
    ),
    svg,
  );
  return { svg, adapter };
}

const shapesIn = (svg: SVGSVGElement) => [
  ...svg.querySelectorAll('[data-testid="draw-shape"]'),
];
const handlesIn = (svg: SVGSVGElement) => [
  ...svg.querySelectorAll('[data-testid="draw-handle"]'),
];

describe("drawTemplate", () => {
  it("draws each kind of shape with its kind and state", async () => {
    const { svg } = await drawn({
      shapes: [POLYGON, LINE, POINT, CIRCLE],
      selection: { shapeId: "shape-1", vertex: null },
    });
    expect(shapesIn(svg).map((el) => el.getAttribute("data-kind"))).toEqual([
      "line",
      "point",
      "circle",
      "polygon",
    ]);
    const polygon = shapesIn(svg).find(
      (el) => el.getAttribute("data-shape-id") === "shape-1",
    );
    expect(polygon?.getAttribute("data-selected")).toBe("true");
    expect(polygon?.querySelectorAll("polygon")).toHaveLength(3);
    expect(
      shapesIn(svg)
        .filter((el) => el !== polygon)
        .every((el) => el.getAttribute("data-selected") === "false"),
    ).toBe(true);
  });

  it("puts the test id on the group that holds everything", async () => {
    const { svg } = await drawn({ shapes: [POLYGON] }, "flat", "draw-overlay");
    expect(
      svg.querySelector(
        '[data-testid="draw-overlay"] [data-testid="draw-shape"]',
      ),
    ).not.toBeNull();
  });

  it("draws the selected shape last, so it is on top", async () => {
    const { svg } = await drawn({
      shapes: [POLYGON, LINE],
      selection: { shapeId: "shape-1", vertex: null },
    });
    expect(shapesIn(svg).at(-1)?.getAttribute("data-shape-id")).toBe("shape-1");
  });

  it("marks an unfinished shape", async () => {
    const { svg } = await drawn({ shapes: [{ ...POLYGON, done: false }] });
    expect(shapesIn(svg)[0]?.getAttribute("data-done")).toBe("false");
  });

  it("leaves out a shape that has nothing to draw yet", async () => {
    const { svg } = await drawn({
      shapes: [
        { ...LINE, vertices: [p(1, 1)], done: false },
        { ...POLYGON, vertices: [], done: false },
        { ...POLYGON, id: "one", vertices: [p(1, 1)], done: false },
        { ...CIRCLE, radiusMetres: undefined, done: false },
      ],
    });
    expect(shapesIn(svg)).toEqual([]);
  });

  it("draws a polygon with two vertices as a line", async () => {
    const { svg } = await drawn({
      shapes: [{ ...POLYGON, vertices: [p(20, 10), p(21, 10)], done: false }],
    });
    expect(shapesIn(svg)[0]?.querySelectorAll("polyline")).toHaveLength(2);
  });

  it("draws the handles it is given, with their kind, the selected vertex and the hovered one", async () => {
    const selection = { shapeId: "shape-1", vertex: 1 };
    const { svg } = await drawn({
      shapes: [POLYGON],
      selection,
      handles: editHandlesFor([POLYGON], selection),
      hoveredHandle: "shape-1:v:0",
    });
    const handles = handlesIn(svg);
    expect(handles).toHaveLength(6);
    expect(
      handles.filter(
        (el) => el.getAttribute("data-handle-kind") === "midpoint",
      ),
    ).toHaveLength(3);
    const handle = (id: string) =>
      handles.find((el) => el.getAttribute("data-handle-id") === id);
    expect(handle("shape-1:v:1")?.getAttribute("data-selected")).toBe("true");
    expect(handle("shape-1:v:0")?.getAttribute("data-hovered")).toBe("true");
    expect(handle("shape-1:v:2")?.getAttribute("data-hovered")).toBe("false");
    expect(handle("shape-1:v:0")?.getAttribute("data-selected")).toBe("false");
  });

  it("draws the selected vertex larger, and a hovered handle larger still", async () => {
    const selection = { shapeId: "shape-1", vertex: 1 };
    const { svg } = await drawn({
      shapes: [POLYGON],
      selection,
      handles: editHandlesFor([POLYGON], selection),
      hoveredHandle: "shape-1:v:0",
    });
    const radius = (id: string) =>
      Number(
        handlesIn(svg)
          .find((el) => el.getAttribute("data-handle-id") === id)
          ?.getAttribute("r"),
      );
    expect(radius("shape-1:v:2")).toBe(7);
    expect(radius("shape-1:v:1")).toBe(10);
    expect(radius("shape-1:v:0")).toBe(9);
    const midpoint = handlesIn(svg).find(
      (el) => el.getAttribute("data-handle-kind") === "midpoint",
    );
    expect(Number(midpoint?.getAttribute("r"))).toBe(4);
  });

  it("draws a hovered midpoint, and a vertex that is both selected and hovered, two pixels larger", async () => {
    const selection = { shapeId: "shape-1", vertex: 1 };
    const handles = editHandlesFor([POLYGON], selection);
    const midpointId = handles.find((handle) => handle.kind === "midpoint")?.id;
    const hoveredMidpoint = await drawn({
      shapes: [POLYGON],
      selection,
      handles,
      hoveredHandle: midpointId ?? null,
    });
    const midpoint = handlesIn(hoveredMidpoint.svg).find(
      (el) => el.getAttribute("data-handle-id") === midpointId,
    );
    expect(Number(midpoint?.getAttribute("r"))).toBe(6);
    expect(midpoint?.getAttribute("data-hovered")).toBe("true");
    const both = await drawn({
      shapes: [POLYGON],
      selection,
      handles,
      hoveredHandle: "shape-1:v:1",
    });
    const vertex = handlesIn(both.svg).find(
      (el) => el.getAttribute("data-handle-id") === "shape-1:v:1",
    );
    expect(Number(vertex?.getAttribute("r"))).toBe(12);
  });

  it("draws a circle's radius handle as a square", async () => {
    const selection = { shapeId: "shape-4", vertex: null };
    const { svg } = await drawn({
      shapes: [CIRCLE],
      selection,
      handles: editHandlesFor([CIRCLE], selection),
      hoveredHandle: "shape-4:r",
    });
    const radius = handlesIn(svg).find(
      (el) => el.getAttribute("data-handle-kind") === "radius",
    );
    expect(radius?.tagName.toLowerCase()).toBe("rect");
    expect(radius?.getAttribute("width")).toBe("18");
  });

  it("draws the handles where the map projects them", async () => {
    const selection: DrawSelection = { shapeId: "shape-1", vertex: null };
    const { svg, adapter } = await drawn({
      shapes: [POLYGON],
      selection,
      handles: editHandlesFor([POLYGON], selection),
    });
    const first = handlesIn(svg).find(
      (el) => el.getAttribute("data-handle-id") === "shape-1:v:0",
    );
    const at = adapter.project(POLYGON.vertices[0] as LatLng);
    expect(Number(first?.getAttribute("cx"))).toBeCloseTo(at.x, 1);
    expect(Number(first?.getAttribute("cy"))).toBeCloseTo(at.y, 1);
  });

  describe("preview", () => {
    const PREVIEW = '[class*="measurePreview"]';
    const previewsIn = (svg: SVGSVGElement, tag: string) => [
      ...svg.querySelectorAll(`${tag}${PREVIEW}`),
    ];
    const pointsOf = (el: Element | undefined) =>
      (el?.getAttribute("points") ?? "")
        .split(" ")
        .map((pair) => pair.split(",").map(Number) as [number, number]);

    it("draws a dashed edge from the last vertex to the pointer for a line being drawn", async () => {
      const hover = p(21, 11);
      const { svg, adapter } = await drawn({
        shapes: [{ ...LINE, done: false }],
        hover,
      });
      const [edge, ...others] = previewsIn(svg, "polyline");
      expect(others).toEqual([]);
      const [from, to] = pointsOf(edge);
      const last = adapter.project(LINE.vertices[1] as LatLng);
      const at = adapter.project(hover);
      expect(from?.[0]).toBeCloseTo(last.x, 1);
      expect(from?.[1]).toBeCloseTo(last.y, 1);
      expect(to?.[0]).toBeCloseTo(at.x, 1);
      expect(to?.[1]).toBeCloseTo(at.y, 1);
    });

    it("closes back to the first vertex for a polygon being drawn", async () => {
      const hover = p(21, 11);
      const { svg, adapter } = await drawn({
        shapes: [{ ...POLYGON, done: false }],
        hover,
      });
      const points = pointsOf(previewsIn(svg, "polyline")[0]);
      const [last, first] = [POLYGON.vertices[2], POLYGON.vertices[0]].map(
        (position) => adapter.project(position as LatLng),
      );
      const at = adapter.project(hover);
      expect(points).toHaveLength(3);
      expect(points[0]?.[0]).toBeCloseTo(last?.x ?? Number.NaN, 1);
      expect(points[1]?.[0]).toBeCloseTo(at.x, 1);
      expect(points[1]?.[1]).toBeCloseTo(at.y, 1);
      expect(points[2]?.[0]).toBeCloseTo(first?.x ?? Number.NaN, 1);
      expect(points[2]?.[1]).toBeCloseTo(first?.y ?? Number.NaN, 1);
    });

    it("draws a ring through the pointer for a circle being drawn, but nothing at its own centre", async () => {
      const draft = { ...CIRCLE, radiusMetres: undefined, done: false };
      const away = await drawn({ shapes: [draft], hover: p(20.2, 10) });
      const [ring, ...others] = previewsIn(away.svg, "polygon");
      expect(others).toEqual([]);
      const points = pointsOf(ring);
      expect(points).toHaveLength(48);
      const centre = away.adapter.project(p(20, 10));
      const through = away.adapter.project(p(20.2, 10));
      const reach = Math.max(...points.map(([x]) => x ?? 0)) - centre.x;
      expect(reach).toBeCloseTo(through.x - centre.x, 0);
      const middle = await drawn({ shapes: [draft], hover: p(20, 10) });
      expect(previewsIn(middle.svg, "polygon")).toHaveLength(0);
    });

    it("draws no preview without a pointer or without a shape being drawn", async () => {
      const finished = await drawn({ shapes: [POLYGON], hover: p(21, 11) });
      expect(finished.svg.querySelectorAll("polyline")).toHaveLength(0);
      const empty = await drawn({
        shapes: [{ ...LINE, vertices: [], done: false }],
        hover: p(21, 11),
      });
      expect(empty.svg.querySelectorAll("polyline")).toHaveLength(0);
      const noPointer = await drawn({
        shapes: [{ ...LINE, done: false }],
      });
      expect(noPointer.svg.querySelectorAll("polyline")).toHaveLength(2);
    });
  });

  describe("on a globe", () => {
    const FAR = p(-160, -10);

    it("leaves out a point on the far side and draws no line wholly there", async () => {
      const { svg } = await drawn(
        {
          shapes: [
            POINT,
            { ...POINT, id: "far-point", vertices: [FAR] },
            { ...LINE, id: "far-line", vertices: [FAR, p(-159, -9)] },
          ],
        },
        "globe",
      );
      expect(
        shapesIn(svg).map((el) => el.getAttribute("data-shape-id")),
      ).toEqual(["shape-3", "far-line"]);
      expect(
        shapesIn(svg).find(
          (el) => el.getAttribute("data-shape-id") === "far-line",
        )?.children,
      ).toHaveLength(0);
    });

    it("draws no fill for a polygon with a hidden vertex, only its visible edges", async () => {
      const polygon: DrawShape = {
        ...POLYGON,
        vertices: [p(20, 10), p(21, 10), FAR],
      };
      const { svg } = await drawn({ shapes: [polygon] }, "globe");
      const [shape] = shapesIn(svg);
      expect(shape?.querySelector("polygon")).toBeNull();
      expect(shape?.querySelectorAll("polyline").length).toBeGreaterThan(0);
    });

    it("draws only the handles on the near side", async () => {
      const shape: DrawShape = {
        ...POLYGON,
        vertices: [p(20, 10), p(21, 10), FAR],
      };
      const selection = { shapeId: shape.id, vertex: null };
      const { svg } = await drawn(
        {
          shapes: [shape],
          selection,
          handles: editHandlesFor([shape], selection),
        },
        "globe",
      );
      const ids = handlesIn(svg).map((el) => el.getAttribute("data-handle-id"));
      expect(ids).toContain("shape-1:v:0");
      expect(ids).not.toContain("shape-1:v:2");
    });

    it("bends a long edge along its great circle and fills the curved outline", async () => {
      const big: DrawShape = {
        ...POLYGON,
        vertices: [p(0, 0), p(40, 0), p(40, 40)],
      };
      const { svg } = await drawn({ shapes: [big] }, "globe");
      const [shape] = shapesIn(svg);
      const fill =
        shape?.querySelector("polygon")?.getAttribute("points") ?? "";
      expect(fill.split(" ").length).toBeGreaterThan(3);
    });

    it("keeps a long edge straight on a flat map", async () => {
      const big: DrawShape = {
        ...POLYGON,
        vertices: [p(0, 0), p(40, 0), p(40, 40)],
      };
      const { svg } = await drawn({ shapes: [big] });
      const [shape] = shapesIn(svg);
      const fill =
        shape?.querySelector("polygon")?.getAttribute("points") ?? "";
      expect(fill.split(" ")).toHaveLength(3);
    });
  });

  it("draws a line and its handles the short way across the antimeridian", async () => {
    const across: DrawShape = { ...LINE, vertices: [p(170, 10), p(-170, 10)] };
    const selection = { shapeId: across.id, vertex: null };
    const { svg } = await drawn({
      shapes: [across],
      selection,
      handles: editHandlesFor([across], selection),
    });
    const xs = (
      shapesIn(svg)[0]
        ?.querySelectorAll("polyline")[1]
        ?.getAttribute("points") ?? ""
    )
      .split(" ")
      .map((pair) => Number(pair.split(",")[0]));
    // Twenty degrees east at zoom 6, where the world is 16,384 pixels wide.
    const width = (16_384 * 20) / 360;
    expect(xs).toHaveLength(2);
    expect((xs[1] ?? 0) - (xs[0] ?? 0)).toBeCloseTo(width, 1);
    const handles = handlesIn(svg).map((handle) =>
      Number(handle.getAttribute("cx")),
    );
    expect(handles).toHaveLength(3);
    for (const x of handles) {
      expect(x).toBeGreaterThanOrEqual((xs[0] ?? 0) - 0.01);
      expect(x).toBeLessThanOrEqual((xs[1] ?? 0) + 0.01);
    }
  });
});
