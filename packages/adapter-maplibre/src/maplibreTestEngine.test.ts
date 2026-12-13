// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { describe, expect, it } from "vitest";
import { describeOpacity, FakeMapLibreMap } from "./maplibreTestEngine";

function engine(...layers: Record<string, unknown>[]): FakeMapLibreMap {
  const map = new FakeMapLibreMap({
    container: document.createElement("div"),
    style: "https://tiles.example/style",
    center: [0, 0],
    zoom: 1,
    bearing: 0,
  });
  map.styleLayers = layers.map((layer) => ({
    source: "mapcairn:a",
    ...layer,
  }));
  return map;
}

describe("describeOpacity", () => {
  it("is 1 for a layer nothing was set on", () => {
    const map = engine(
      { id: "a:fill", type: "fill", paint: { "fill-opacity": 0.18 } },
      { id: "a:line", type: "line", paint: {} },
    );
    expect(describeOpacity(map, "a")).toBe(1);
  });

  it("reads the one value every engine layer carries", () => {
    const map = engine(
      {
        id: "a:fill",
        type: "fill",
        paint: { "fill-opacity": ["*", 0.4, ["get", "fillOpacity"]] },
      },
      {
        id: "a:pattern",
        type: "fill",
        paint: { "fill-pattern": "p", "fill-opacity": 0.4 },
      },
      { id: "a:line", type: "line", paint: { "line-opacity": 0.4 } },
      {
        id: "a:label",
        type: "symbol",
        paint: { "icon-opacity": 0.4, "text-opacity": 0.4 },
      },
    );
    expect(describeOpacity(map, "a")).toBe(0.4);
  });

  it.each([
    [
      "a casing left opaque",
      [
        { id: "a:casing", type: "line", paint: {} },
        { id: "a:line", type: "line", paint: { "line-opacity": 0.4 } },
      ],
    ],
    [
      "a fill that replaces its own opacity instead of multiplying it",
      [
        { id: "a:fill", type: "fill", paint: { "fill-opacity": 0.4 } },
        { id: "a:line", type: "line", paint: { "line-opacity": 0.4 } },
      ],
    ],
    [
      "a label whose text is left opaque",
      [
        { id: "a:label", type: "symbol", paint: { "icon-opacity": 0.4 } },
        { id: "a:line", type: "line", paint: { "line-opacity": 0.4 } },
      ],
    ],
    [
      "two layers that disagree",
      [
        { id: "a:one", type: "line", paint: { "line-opacity": 0.4 } },
        { id: "a:two", type: "line", paint: { "line-opacity": 0.6 } },
      ],
    ],
  ])("does not report a layer as faded when %s", (_name, layers) => {
    expect(describeOpacity(engine(...layers), "a")).toBeNaN();
  });

  it("ignores the engine layers of another data layer", () => {
    const map = engine(
      {
        id: "b:line",
        type: "line",
        source: "mapcairn:b",
        paint: { "line-opacity": 0.4 },
      },
      { id: "a:line", type: "line", paint: {} },
    );
    expect(describeOpacity(map, "a")).toBe(1);
  });
});
