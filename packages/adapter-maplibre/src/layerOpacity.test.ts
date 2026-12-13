// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { describe, expect, it } from "vitest";
import { opacityPaint } from "./layerOpacity";

describe("opacityPaint", () => {
  it("sets the one opacity property of a raster, line and heatmap layer", () => {
    expect(opacityPaint({ id: "a", type: "raster" }, 0.4)).toEqual([
      ["raster-opacity", 0.4],
    ]);
    expect(opacityPaint({ id: "a", type: "line" }, 0.4)).toEqual([
      ["line-opacity", 0.4],
    ]);
    expect(opacityPaint({ id: "a", type: "heatmap" }, 0.4)).toEqual([
      ["heatmap-opacity", 0.4],
    ]);
  });

  it("sets the icon and the text of a symbol layer", () => {
    expect(opacityPaint({ id: "a", type: "symbol" }, 0.4)).toEqual([
      ["icon-opacity", 0.4],
      ["text-opacity", 0.4],
    ]);
  });

  it("multiplies the opacity a fill layer already has, so a translucent fill stays translucent", () => {
    expect(
      opacityPaint(
        { id: "a", type: "fill", paint: { "fill-opacity": 0.18 } },
        0.5,
      ),
    ).toEqual([["fill-opacity", ["*", 0.5, 0.18]]]);
    expect(
      opacityPaint(
        {
          id: "a",
          type: "fill",
          paint: { "fill-opacity": ["get", "fillOpacity"] },
        },
        0.5,
      ),
    ).toEqual([["fill-opacity", ["*", 0.5, ["get", "fillOpacity"]]]]);
  });

  it("sets a fill layer that has no opacity of its own, such as a hatch", () => {
    expect(
      opacityPaint(
        { id: "a", type: "fill", paint: { "fill-pattern": "p" } },
        0.5,
      ),
    ).toEqual([["fill-opacity", 0.5]]);
  });

  it("leaves a layer of another type alone", () => {
    expect(opacityPaint({ id: "a", type: "background" }, 0.4)).toEqual([]);
  });
});
