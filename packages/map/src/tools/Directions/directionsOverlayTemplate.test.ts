// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import {
  type DirectionStop,
  FAKE_VECTOR_BASEMAP,
  FakeMapAdapter,
  type MapProjection,
  type ViewState,
} from "@mapcairn/core";
import { render } from "lit";
import { describe, expect, it } from "vitest";
import { overlayPlacement } from "../../host/overlays/geometry";
import { directionsOverlayTemplate } from "./directionsOverlayTemplate";

const VIEW: ViewState = { center: { lat: 10, lng: 20 }, zoom: 6, bearing: 0 };

function stop(id: string, lat: number, lng: number): DirectionStop {
  return { id, position: { lat, lng }, label: id };
}

async function drawn(
  stops: readonly DirectionStop[],
  crosshairAt: { x: number; y: number } | null,
  projection: MapProjection = "flat",
): Promise<SVGSVGElement> {
  const adapter = new FakeMapAdapter();
  await adapter.mount(document.createElement("div"), {
    view: VIEW,
    basemap: FAKE_VECTOR_BASEMAP,
    reducedMotion: true,
    projection,
  });
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  render(
    directionsOverlayTemplate(
      overlayPlacement(adapter, VIEW, projection),
      stops,
      crosshairAt,
      "overlay",
    ),
    svg,
  );
  return svg;
}

describe("directionsOverlayTemplate", () => {
  it("draws each stop as a disc with its letter, in order", async () => {
    const svg = await drawn([stop("a", 10, 20), stop("b", 10.5, 20.5)], null);
    const stops = svg.querySelectorAll('[data-testid="directions-stop"]');
    expect([...stops].map((s) => s.querySelector("text")?.textContent)).toEqual(
      ["A", "B"],
    );
    expect(stops[0]?.querySelector("circle")?.getAttribute("r")).toBe("12");
    expect(
      svg.querySelector('[data-testid="directions-crosshair"]'),
    ).toBeNull();
  });

  it("draws the crosshair where it is told to", async () => {
    const svg = await drawn([], { x: 120, y: 80 });
    const crosshair = svg.querySelector('[data-testid="directions-crosshair"]');
    expect(crosshair?.querySelectorAll("line")).toHaveLength(4);
    expect(crosshair?.querySelector("line")?.getAttribute("y1")).toBe("80");
  });

  it("leaves out a stop on the far side of a globe", async () => {
    const svg = await drawn(
      [stop("a", 10, 20), stop("b", -10, -160)],
      null,
      "globe",
    );
    expect(
      svg.querySelectorAll('[data-testid="directions-stop"]'),
    ).toHaveLength(1);
  });
});
