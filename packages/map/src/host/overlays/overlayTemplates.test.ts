// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import {
  FAKE_VECTOR_BASEMAP,
  FakeMapAdapter,
  type LatLng,
  type MapPlacement,
  type MapProjection,
  type ViewState,
} from "@mapcairn/core";
import { type nothing, render, type TemplateResult } from "lit";
import { describe, expect, it } from "vitest";
import { overlayPlacement } from "./geometry";
import {
  accuracyTemplate,
  crosshairTemplate,
  measureTemplate,
  pinTemplate,
} from "./overlayTemplates";

const VIEW: ViewState = { center: { lat: 10, lng: 20 }, zoom: 6, bearing: 0 };
const A: LatLng = { lat: 10, lng: 20 };
const B: LatLng = { lat: 10.5, lng: 20.5 };
const C: LatLng = { lat: 9.5, lng: 21 };
/** Opposite the view centre, so a globe hides it. */
const FAR: LatLng = { lat: -10, lng: -160 };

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
  const placement: MapPlacement = overlayPlacement(adapter, view, projection);
  return { adapter, placement };
}

/** Draws a template into a detached SVG, as the overlay layer does. */
function draw(template: TemplateResult | typeof nothing): SVGSVGElement {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  render(template, svg);
  return svg;
}

describe("pinTemplate", () => {
  it("puts the pin's tip on the projected point", async () => {
    const { adapter, placement } = await mapOf();
    const { x, y } = adapter.project(B);
    const pin = draw(pinTemplate(placement, B, "pin")).querySelector(
      '[data-testid="pin"]',
    );
    expect(pin?.getAttribute("transform")).toBe(
      `translate(${Math.round(x * 100) / 100} ${Math.round(y * 100) / 100})`,
    );
    expect(pin?.querySelectorAll("path, circle")).toHaveLength(2);
  });

  it("draws nothing for a point on the far side of a globe", async () => {
    const { placement } = await mapOf("globe");
    expect(draw(pinTemplate(placement, FAR)).childElementCount).toBe(0);
  });
});

describe("accuracyTemplate", () => {
  it("draws a halo and then an outline of the same place and size", async () => {
    const { adapter, placement } = await mapOf();
    const svg = draw(
      accuracyTemplate(placement, adapter.metresPerPixel(A.lat), A, 20_000),
    );
    const [halo, outline] = [...svg.querySelectorAll("circle")];
    expect(Number(outline?.getAttribute("r"))).toBeCloseTo(
      20_000 / adapter.metresPerPixel(A.lat),
      1,
    );
    for (const name of ["cx", "cy", "r"]) {
      expect(halo?.getAttribute(name)).toBe(outline?.getAttribute(name));
    }
    expect(halo?.getAttribute("class")).not.toBe(
      outline?.getAttribute("class"),
    );
  });

  it("keeps a tiny circle visible and leaves out one on the far side of a globe", async () => {
    const flat = await mapOf();
    const tiny = draw(accuracyTemplate(flat.placement, 100, A, 1));
    expect(tiny.querySelector("circle")?.getAttribute("r")).toBe("8");
    const globe = await mapOf("globe");
    expect(
      draw(accuracyTemplate(globe.placement, 100, FAR, 1)).childElementCount,
    ).toBe(0);
  });
});

describe("crosshairTemplate", () => {
  it("draws a halo cross under a line cross at the point", () => {
    const lines = [
      ...draw(crosshairTemplate({ x: 120.126, y: 80 }, "x")).querySelectorAll(
        "line",
      ),
    ];
    expect(lines).toHaveLength(4);
    expect(lines[0]?.getAttribute("x1")).toBe("110.13");
    expect(lines[0]?.getAttribute("y1")).toBe("80");
    expect(lines[1]?.getAttribute("y2")).toBe("90");
    expect(lines[0]?.getAttribute("class")).toBe(
      lines[1]?.getAttribute("class"),
    );
    expect(lines[0]?.getAttribute("class")).not.toBe(
      lines[2]?.getAttribute("class"),
    );
  });
});

describe("measureTemplate", () => {
  it("draws a halo and a line under the vertices of a distance", async () => {
    const { placement } = await mapOf();
    const group = draw(
      measureTemplate(placement, [A, B, C], "distance", undefined, "m"),
    ).querySelector('[data-testid="m"]');
    expect(group?.getAttribute("data-mode")).toBe("distance");
    expect(group?.querySelectorAll("polyline")).toHaveLength(2);
    expect(group?.querySelectorAll("polygon")).toHaveLength(0);
    expect(group?.querySelectorAll("circle")).toHaveLength(3);
  });

  it("fills a closed area and previews the pointer back to its first point", async () => {
    const { placement } = await mapOf();
    const group = draw(
      measureTemplate(placement, [A, B], "area", C, "m"),
    ).querySelector('[data-testid="m"]');
    expect(group?.querySelectorAll("polygon")).toHaveLength(1);
    const preview = group?.querySelectorAll("polyline")[3];
    expect(preview?.getAttribute("points")?.split(" ")).toHaveLength(3);
  });

  it("draws nothing for a pointer with no point to connect it to", async () => {
    const { placement } = await mapOf();
    const group = draw(
      measureTemplate(placement, [], "distance", C, "m"),
    ).querySelector('[data-testid="m"]');
    expect(group?.childElementCount).toBe(0);
  });

  it("stops at the horizon of a globe", async () => {
    const { placement } = await mapOf("globe");
    const svg = draw(measureTemplate(placement, [A, B, FAR, C], "distance"));
    expect(svg.querySelectorAll("circle")).toHaveLength(3);
    expect(svg.querySelectorAll("polyline")).toHaveLength(4);
  });

  it("bends a long line along its great circle on a globe, and keeps it straight on a flat map", async () => {
    const far: LatLng = { lat: 40, lng: 50 };
    const pointCount = (svg: SVGSVGElement) =>
      (svg.querySelectorAll("polyline")[1]?.getAttribute("points") ?? "").split(
        " ",
      ).length;
    const globe = await mapOf("globe");
    expect(
      pointCount(draw(measureTemplate(globe.placement, [A, far], "distance"))),
    ).toBeGreaterThan(10);
    const flat = await mapOf();
    expect(
      pointCount(draw(measureTemplate(flat.placement, [A, far], "distance"))),
    ).toBe(2);
  });

  it("draws a closed area of three points as a fill and a halo and line outline, with vertices of the set radius", async () => {
    const { placement } = await mapOf();
    const svg = draw(measureTemplate(placement, [A, B, C], "area"));
    expect(svg.querySelectorAll("polygon")).toHaveLength(3);
    expect(svg.querySelector("polyline")).toBeNull();
    const vertices = svg.querySelectorAll("circle");
    expect(vertices).toHaveLength(3);
    expect(vertices[0]?.getAttribute("r")).toBe("5");
  });

  it("previews the pointer from a single point of an area, with no fill", async () => {
    const { placement } = await mapOf();
    const svg = draw(measureTemplate(placement, [A], "area", C));
    expect(svg.querySelector("polygon")).toBeNull();
    const lines = svg.querySelectorAll("polyline");
    expect(lines).toHaveLength(2);
    expect(lines[1]?.getAttribute("points")?.split(" ")).toHaveLength(2);
  });

  it("does not fill the area when the pointer is beyond the horizon of a globe", async () => {
    const { placement } = await mapOf("globe");
    const svg = draw(measureTemplate(placement, [A, B, C], "area", FAR));
    // Only the outline's halo and line: no fill under them.
    expect(svg.querySelectorAll("polygon")).toHaveLength(2);
  });

  it("draws no fill for an area while a vertex is hidden on a globe", async () => {
    const { placement } = await mapOf("globe");
    const svg = draw(measureTemplate(placement, [A, B, FAR], "area"));
    expect(svg.querySelector("polygon")).toBeNull();
    expect(svg.querySelectorAll("polyline")).toHaveLength(2);
  });
});

describe("across the antimeridian on a flat map", () => {
  const EAST: LatLng = { lat: 10, lng: 170 };
  const WEST: LatLng = { lat: 10, lng: -170 };
  /** Twenty degrees of longitude at zoom 4, in pixels. */
  const TWENTY_DEGREES_PX = 4096 / 18;

  it("draws a segment from 170 E to 170 W the short way, from either side", async () => {
    for (const lng of [178, -178]) {
      const { adapter, placement } = await mapOf("flat", {
        center: { lat: 10, lng },
        zoom: 4,
        bearing: 0,
      });
      const [first, second] = (
        draw(measureTemplate(placement, [EAST, WEST], "distance"))
          .querySelectorAll("polyline")[1]
          ?.getAttribute("points") ?? ""
      )
        .split(" ")
        .map((pair) => Number(pair.split(",")[0]));
      expect((second ?? 0) - (first ?? 0)).toBeCloseTo(TWENTY_DEGREES_PX, 1);
      const centre = adapter.project(adapter.getView().center).x;
      expect(Math.abs((first ?? 0) - centre)).toBeLessThan(TWENTY_DEGREES_PX);
    }
  });

  it("draws a pin just across the antimeridian beside the centre, not a world away", async () => {
    const { adapter, placement } = await mapOf("flat", {
      center: { lat: 10, lng: 178 },
      zoom: 4,
      bearing: 0,
    });
    const pin = draw(pinTemplate(placement, WEST, "pin")).querySelector(
      '[data-testid="pin"]',
    );
    const x = Number(
      (pin?.getAttribute("transform") ?? "")
        .replace("translate(", "")
        .split(" ")[0],
    );
    const centre = adapter.project(adapter.getView().center);
    // 170 W is 12 degrees east of 178 E: 4096 * 12 / 360 pixels.
    expect(x - centre.x).toBeCloseTo((4096 * 12) / 360, 1);
  });
});
