// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import {
  FAKE_VECTOR_BASEMAP,
  FakeMapAdapter,
  type LatLng,
  type LayerGeometry,
  SAMPLE_FEED_LAYER,
  type ViewState,
} from "@mapcairn/core";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mountElement, unmountElements } from "../../elementTestUtils";
import { definePrivateElements } from "../../lit/elements";
import type { OverlayScene, OverlaysElement } from "./OverlaysElement";

const tags = definePrivateElements();
const VIEW: ViewState = { center: { lat: 10, lng: 20 }, zoom: 6, bearing: 0 };
const A: LatLng = { lat: 10, lng: 20 };
const B: LatLng = { lat: 10.5, lng: 20.5 };
const NO_DIRECTIONS = { stops: [], crosshairAt: null };
const POINT_GEOMETRY: LayerGeometry = { type: "Point", coordinates: [20, 10] };

beforeEach(() => {
  // jsdom has no layout, so the fake map would be zero pixels wide and see nothing.
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue(
    new DOMRect(0, 0, 800, 600),
  );
});

async function sceneOf(
  parts: Partial<OverlayScene> = {},
  view: ViewState = VIEW,
): Promise<OverlayScene> {
  const map = new FakeMapAdapter();
  await map.mount(document.createElement("div"), {
    view,
    basemap: FAKE_VECTOR_BASEMAP,
    reducedMotion: true,
  });
  return {
    map,
    view,
    projection: "flat",
    selected: null,
    highlights: null,
    drawn: null,
    accuracy: null,
    centreCrosshair: false,
    directions: NO_DIRECTIONS,
    pin: null,
    ...parts,
  };
}

async function mountOverlays(scene?: OverlayScene): Promise<OverlaysElement> {
  const element = document.createElement(tags.overlays) as OverlaysElement;
  element.scene = scene;
  return mountElement(element);
}

const testIds = (element: Element) =>
  [...element.querySelectorAll("[data-testid]")].map((found) =>
    found.getAttribute("data-testid"),
  );

describe("the private overlays element", () => {
  afterEach(() => {
    unmountElements();
    vi.restoreAllMocks();
  });

  it("is hidden from assistive technology and holds one SVG", async () => {
    const element = await mountOverlays(await sceneOf());
    expect(element).toHaveAttribute("aria-hidden", "true");
    expect(element.querySelectorAll("svg")).toHaveLength(1);
    expect(element.querySelector("svg")).toHaveAttribute("aria-hidden", "true");
    expect(element.querySelector("svg")).toHaveAttribute("focusable", "false");
  });

  it("draws nothing until it is given a scene", async () => {
    const element = await mountOverlays();
    expect(element.querySelector("svg")).toBeNull();
  });

  it("draws the directions overlay and nothing else for an empty scene", async () => {
    const element = await mountOverlays(await sceneOf());
    expect(testIds(element)).toEqual(["directions-overlay"]);
  });

  it("draws the centre crosshair only when the scene asks for it", async () => {
    const without = await mountOverlays(await sceneOf());
    expect(testIds(without)).not.toContain("centre-crosshair");
    const withIt = await mountOverlays(
      await sceneOf({ centreCrosshair: true }),
    );
    expect(testIds(withIt)).toContain("centre-crosshair");
  });

  it("stacks the open card's ring, the selected set, the drawn shapes, the accuracy circle, the centre crosshair, the directions and the pin in that order", async () => {
    const element = await mountOverlays(
      await sceneOf({
        selected: { id: "s", geometry: POINT_GEOMETRY, fields: {} },
        highlights: [
          {
            status: "shown",
            ref: { layerId: SAMPLE_FEED_LAYER.id, featureId: "h" },
            definition: SAMPLE_FEED_LAYER,
            feature: { id: "h", geometry: POINT_GEOMETRY, fields: {} },
          },
        ],
        drawn: {
          shapes: [
            {
              id: "d",
              kind: "point",
              label: "Point 1",
              vertices: [A],
              done: true,
            },
          ],
          selection: null,
          handles: [],
          hoveredHandle: null,
        },
        accuracy: { center: A, accuracyMetres: 500 },
        centreCrosshair: true,
        directions: {
          stops: [{ id: "a", position: A }],
          crosshairAt: { x: 10, y: 20 },
        },
        pin: B,
      }),
    );
    expect(testIds(element)).toEqual([
      "selection-marker",
      "selection-highlights",
      "selection-highlight",
      "draw-overlay",
      "draw-shape",
      "accuracy-circle-halo",
      "accuracy-circle",
      "centre-crosshair",
      "directions-overlay",
      "directions-stop",
      "directions-crosshair",
      "pin-marker",
    ]);
  });

  it("sizes the accuracy circle from the ground resolution at its latitude, and again at a new zoom", async () => {
    const element = await mountOverlays(
      await sceneOf({ accuracy: { center: A, accuracyMetres: 20_000 } }),
    );
    const radius = () =>
      Number(
        element
          .querySelector('[data-testid="accuracy-circle"]')
          ?.getAttribute("r"),
      );
    const scene = element.scene as OverlayScene;
    expect(radius()).toBeCloseTo(20_000 / scene.map.metresPerPixel(A.lat), 1);
    const before = radius();
    element.scene = await sceneOf(
      { accuracy: { center: A, accuracyMetres: 20_000 } },
      { ...VIEW, zoom: VIEW.zoom + 1 },
    );
    await element.updateComplete;
    expect(radius()).toBeCloseTo(before * 2, 1);
  });

  it("places the marks again when it is given the view the map moved to", async () => {
    const element = await mountOverlays(await sceneOf({ pin: B }));
    const before = element
      .querySelector('[data-testid="pin-marker"]')
      ?.getAttribute("transform");
    const moved = await sceneOf(
      { pin: B },
      { ...VIEW, center: { lat: 10, lng: 21 } },
    );
    element.scene = moved;
    await element.updateComplete;
    const after = element
      .querySelector('[data-testid="pin-marker"]')
      ?.getAttribute("transform");
    expect(after).toBe(
      `translate(${Math.round(moved.map.project(B).x * 100) / 100} ${Math.round(moved.map.project(B).y * 100) / 100})`,
    );
    expect(after).not.toBe(before);
  });

  it("takes a mark away when its state goes", async () => {
    const element = await mountOverlays(await sceneOf({ pin: B }));
    element.scene = await sceneOf();
    await element.updateComplete;
    expect(element.querySelector('[data-testid="pin-marker"]')).toBeNull();
  });
});
