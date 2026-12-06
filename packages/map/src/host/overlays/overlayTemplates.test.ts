// SPDX-License-Identifier: Apache-2.0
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
  pinTemplate,
} from "./overlayTemplates";

const VIEW: ViewState = { center: { lat: 10, lng: 20 }, zoom: 6, bearing: 0 };
const A: LatLng = { lat: 10, lng: 20 };
const B: LatLng = { lat: 10.5, lng: 20.5 };
const _C: LatLng = { lat: 9.5, lng: 21 };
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

describe("across the antimeridian on a flat map", () => {
  const WEST: LatLng = { lat: 10, lng: -170 };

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
