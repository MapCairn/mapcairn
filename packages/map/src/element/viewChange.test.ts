// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { describe, expect, it } from "vitest";
import type { MapContextValue } from "../host/mapContextValue";
import { onlyTheViewDiffers } from "./viewChange";

const drawn = {
  adapter: null,
  hostElement: null,
  view: { center: { lat: 0, lng: 0 }, zoom: 3, bearing: 0 },
  projection: "flat",
  minZoom: 0,
  maxZoom: 18,
  canZoomIn: true,
  canZoomOut: true,
  loading: false,
  tileError: false,
  error: null,
  onUserZoom: () => undefined,
  label: "Map",
} as unknown as MapContextValue;

const { onUserZoom: _onUserZoom, label: _label, ...engine } = drawn;

describe("onlyTheViewDiffers", () => {
  it("is true for a state that is the same", () => {
    expect(onlyTheViewDiffers(drawn, engine)).toBe(true);
  });

  it("is true when the view and what follows from its zoom differ", () => {
    expect(
      onlyTheViewDiffers(drawn, {
        ...engine,
        view: { center: { lat: 5, lng: 5 }, zoom: 18, bearing: 20 },
        canZoomIn: false,
      }),
    ).toBe(true);
  });

  it.each([
    ["loading", { loading: true }],
    ["the shape", { projection: "globe" }],
    ["the zoom limits", { maxZoom: 22 }],
    ["a tile error", { tileError: true }],
    ["the engine", { adapter: {} }],
  ])("is false when %s differs too", (_name, change) => {
    expect(
      onlyTheViewDiffers(drawn, {
        ...engine,
        view: { center: { lat: 5, lng: 5 }, zoom: 4, bearing: 0 },
        ...change,
      } as typeof engine),
    ).toBe(false);
  });
});
