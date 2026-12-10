// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { DEFAULT_BASEMAP_BACKGROUND, type LegendEntry } from "@mapcairn/core";
import { tokenValues } from "@mapcairn/theme";
import { render as renderLit, type TemplateResult } from "lit";
import { afterEach, describe, expect, it } from "vitest";
import { type GlyphSpec, legendGlyphSpec } from "./glyphSpec";
import { glyphTemplate } from "./glyphTemplate";
import { markerGlyphTemplate } from "./markerGlyphTemplate";
import { shapeGlyphTemplate } from "./shapeGlyphTemplate";

const { edge, halo, edgeWidth, haloWidth } = tokenValues.dataMarker;
const hosts: HTMLElement[] = [];

function drawLit(template: TemplateResult): HTMLElement {
  const host = document.createElement("div");
  document.body.append(host);
  hosts.push(host);
  renderLit(template, host);
  return host;
}

afterEach(() => {
  for (const host of hosts.splice(0)) {
    host.remove();
  }
});

describe("shapeGlyphTemplate", () => {
  const draw = (
    options: Partial<Parameters<typeof shapeGlyphTemplate>[0]> = {},
    patternId = "mapcairn-hatch-a",
  ) =>
    drawLit(
      shapeGlyphTemplate(
        { swatch: "area", colour: "ordinal-3", ...options },
        patternId,
      ),
    ).querySelector("svg") as SVGSVGElement;

  it("is decorative: the words beside it carry the meaning", () => {
    const svg = draw();

    expect(svg.getAttribute("aria-hidden")).toBe("true");
    expect(svg.getAttribute("focusable")).toBe("false");
    expect(svg.getAttribute("viewBox")).toBe("0 0 28 16");
    expect(svg.getAttribute("width")).toBe("28");
    expect(svg.getAttribute("height")).toBe("16");
  });

  it("fills an area with the colour and outlines it in the ink", () => {
    const svg = draw({ width: 2 });
    const fill = svg.querySelector("[data-part='fill']");
    const outline = svg.querySelector("[data-part='outline']");

    expect(fill?.getAttribute("fill")).toBe(
      tokenValues.dataPalette["ordinal-3"],
    );
    expect(fill?.getAttribute("fill-opacity")).toBe("0.7");
    expect(outline?.getAttribute("stroke")).toBe(edge);
    expect(outline?.getAttribute("stroke-width")).toBe("2");
    expect(outline?.hasAttribute("stroke-dasharray")).toBe(false);
    expect(svg.hasAttribute("data-pattern")).toBe(false);
    expect(svg.querySelector("pattern")).toBeNull();
  });

  it("hatches an area with the pattern, under the id it was given", () => {
    for (const pattern of ["stripes", "dots", "crosshatch"] as const) {
      const svg = draw({ pattern }, "mapcairn-hatch-xyz");
      const cell = svg.querySelector("pattern");

      expect(svg.getAttribute("data-pattern")).toBe(pattern);
      expect(cell?.id).toBe("mapcairn-hatch-xyz");
      expect(cell?.getAttribute("width")).toBe("6");
      expect(cell?.getAttribute("patternUnits")).toBe("userSpaceOnUse");
      expect(
        svg.querySelector("[data-part='hatch']")?.getAttribute("fill"),
      ).toBe("url(#mapcairn-hatch-xyz)");
    }
  });

  it("draws the marks of each pattern in the ink", () => {
    expect(
      draw({ pattern: "stripes" })
        .querySelector("pattern path")
        ?.getAttribute("stroke-width"),
    ).toBe("1");
    expect(
      draw({ pattern: "crosshatch" })
        .querySelector("pattern path")
        ?.getAttribute("stroke-width"),
    ).toBe("0.8");
    const dot = draw({ pattern: "dots" }).querySelector("pattern circle");
    expect(dot?.getAttribute("fill")).toBe(edge);
    expect(dot?.getAttribute("r")).toBe("1.1");
  });

  it("draws no hatching for solid, or for a line", () => {
    expect(draw({ pattern: "solid" }).querySelector("pattern")).toBeNull();
    expect(
      draw({ swatch: "line", pattern: "dots" }).querySelector("pattern"),
    ).toBeNull();
  });

  it("dashes the outline of an area", () => {
    expect(
      draw({ dash: "dashed" })
        .querySelector("[data-part='outline']")
        ?.getAttribute("stroke-dasharray"),
    ).toBe("4 3");
    expect(
      draw({ dash: "dotted" })
        .querySelector("[data-part='outline']")
        ?.getAttribute("stroke-dasharray"),
    ).toBe("1 3");
  });

  it("backs an area with the light ground the map draws it on, under the fill", () => {
    const svg = draw();
    const parts = [...svg.querySelectorAll("[data-part]")].map((part) =>
      part.getAttribute("data-part"),
    );
    const ground = svg.querySelector("[data-part='ground']");

    expect(parts.slice(0, 2)).toEqual(["ground", "fill"]);
    expect(ground?.getAttribute("fill")).toBe(DEFAULT_BASEMAP_BACKGROUND);
    expect(ground?.hasAttribute("fill-opacity")).toBe(false);
  });

  it("draws a line as a coloured stroke over a white casing, with its width and dash", () => {
    const svg = draw({
      swatch: "line",
      colour: "vermillion",
      width: 5,
      dash: "dotted",
    });
    const casing = svg.querySelector("[data-part='casing']");
    const line = svg.querySelector("[data-part='line']");

    expect(svg.querySelector("[data-part='fill']")).toBeNull();
    expect(svg.querySelector("[data-part='ground']")).toBeNull();
    expect(casing?.getAttribute("stroke")).toBe(halo);
    expect(casing?.getAttribute("stroke-width")).toBe("8");
    expect(casing?.hasAttribute("stroke-dasharray")).toBe(false);
    expect(line?.getAttribute("stroke")).toBe(
      tokenValues.dataPalette.vermillion,
    );
    expect(line?.getAttribute("stroke-width")).toBe("5");
    expect(line?.getAttribute("stroke-dasharray")).toBe("1 3");
    expect(line?.getAttribute("x1")).toBe("2");
    expect(line?.getAttribute("x2")).toBe("26");
    expect(line?.getAttribute("y1")).toBe("8");
    expect(line?.getAttribute("y2")).toBe("8");
  });

  it("caps a very wide stroke so it fits the swatch", () => {
    expect(
      draw({ swatch: "line", width: 12 })
        .querySelector("[data-part='line']")
        ?.getAttribute("stroke-width"),
    ).toBe("6");
  });

  it("draws the svg namespace, so the browser paints it", () => {
    const svg = draw({ pattern: "dots" });

    expect(svg.namespaceURI).toBe("http://www.w3.org/2000/svg");
    expect(svg.querySelector("rect")?.namespaceURI).toBe(
      "http://www.w3.org/2000/svg",
    );
    expect(svg.querySelector("circle")?.namespaceURI).toBe(
      "http://www.w3.org/2000/svg",
    );
  });

  it("takes its size from a class, never a style, so the page's policy allows it", () => {
    const host = drawLit(
      shapeGlyphTemplate(
        { swatch: "area", colour: "blue", pattern: "dots" },
        "mapcairn-hatch-a",
      ),
    );

    expect(host.querySelector("svg")?.getAttribute("class")).toBeTruthy();
    expect(host.querySelector("[style]")).toBeNull();
  });
});

describe("markerGlyphTemplate", () => {
  const draw = (shape: "circle" | "square" | "diamond" | "triangle") =>
    drawLit(
      markerGlyphTemplate({ shape, colour: "ordinal-5", radius: 6 }),
    ).querySelector("svg") as SVGSVGElement;

  it("is decorative: the words beside it carry the meaning", () => {
    const svg = draw("circle");

    expect(svg.getAttribute("aria-hidden")).toBe("true");
    expect(svg.getAttribute("focusable")).toBe("false");
    expect(svg.getAttribute("stroke-linejoin")).toBe("round");
  });

  it("draws the fill over a dark edge over a white halo", () => {
    const groups = [...draw("circle").querySelectorAll("g")];

    expect(groups.map((group) => group.getAttribute("fill"))).toEqual([
      halo,
      edge,
      tokenValues.dataPalette["ordinal-5"],
    ]);
    expect(groups.map((group) => group.hasAttribute("stroke"))).toEqual([
      true,
      true,
      false,
    ]);
    expect(groups.map((group) => group.children.length)).toEqual([1, 1, 1]);
  });

  it("strokes the halo and the edge by the marker's token widths, out from the fill", () => {
    const [outer, inner, fill] = [...draw("circle").querySelectorAll("g")];

    expect(outer?.getAttribute("stroke")).toBe(halo);
    expect(Number(outer?.getAttribute("stroke-width"))).toBe(
      2 * (edgeWidth + haloWidth),
    );
    expect(inner?.getAttribute("stroke")).toBe(edge);
    expect(Number(inner?.getAttribute("stroke-width"))).toBe(2 * edgeWidth);
    expect(fill?.hasAttribute("stroke")).toBe(false);
  });

  it("makes room for the edge and halo around every shape", () => {
    for (const shape of ["circle", "square", "diamond", "triangle"] as const) {
      const extent = Number(draw(shape).getAttribute("width")) / 2;

      expect(extent).toBeGreaterThanOrEqual(6 + edgeWidth + haloWidth);
    }
  });

  it("draws each shape as its own element", () => {
    expect(draw("circle").querySelector("g > circle")).not.toBeNull();
    expect(draw("square").querySelector("g > rect")).not.toBeNull();
    expect(draw("diamond").querySelector("g > polygon")).not.toBeNull();
    expect(draw("triangle").querySelector("g > polygon")).not.toBeNull();
  });
});

describe("glyphTemplate", () => {
  const patternId = "mapcairn-hatch-r0";
  const entries: readonly LegendEntry[] = [
    { label: "Marker", colour: "blue", shape: "diamond", radius: 6 },
    { label: "Triangle", colour: "ordinal-2", shape: "triangle", radius: 4 },
    { label: "Square", colour: "vermillion", shape: "square", radius: 9 },
    { label: "Circle", colour: "ordinal-5", shape: "circle", radius: 3 },
    {
      label: "Area",
      colour: "blue",
      shape: "circle",
      radius: 6,
      swatch: "area",
    },
    {
      label: "Hatched area",
      colour: "ordinal-3",
      shape: "circle",
      radius: 6,
      swatch: "area",
      pattern: "crosshatch",
      dash: "dashed",
      width: 2,
    },
    {
      label: "Line",
      colour: "vermillion",
      shape: "circle",
      radius: 6,
      swatch: "line",
      dash: "dotted",
      width: 12,
    },
    {
      label: "Density",
      colour: "blue",
      shape: "circle",
      radius: 6,
      swatch: "density",
    },
  ];

  function coloured(entry: LegendEntry): GlyphSpec {
    return legendGlyphSpec(entry) as GlyphSpec;
  }

  it.each(entries)("draws $label as one decorative svg", (entry) => {
    const host = drawLit(glyphTemplate(coloured(entry), patternId));

    expect(host.querySelectorAll("svg")).toHaveLength(1);
    expect(host.querySelector("svg")?.getAttribute("aria-hidden")).toBe("true");
  });

  it("draws a marker entry as a marker, and area or line entries as swatches", () => {
    const entry = (label: string) =>
      entries.find((candidate) => candidate.label === label) as LegendEntry;
    const marker = entry("Marker");
    const area = entry("Area");
    const hatched = entry("Hatched area");
    const line = entry("Line");
    const draw = (shown: LegendEntry) =>
      drawLit(glyphTemplate(coloured(shown), patternId));

    expect(draw(marker).querySelector("svg g")).not.toBeNull();
    expect(draw(area).querySelector("[data-part='fill']")).not.toBeNull();
    expect(
      draw(hatched).querySelector("svg")?.getAttribute("data-pattern"),
    ).toBe("crosshatch");
    expect(
      draw(line)
        .querySelector("[data-part='line']")
        ?.getAttribute("stroke-width"),
    ).toBe("6");
  });
});
