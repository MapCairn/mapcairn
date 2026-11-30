// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import {
  createFakeServices,
  FakeMessageCatalogue,
  type LegendEntry,
} from "@mapcairn/core";
import { tokenValues } from "@mapcairn/theme";
import { render as renderReact } from "@testing-library/react";
import { render as renderLit, type TemplateResult } from "lit";
import type { ReactElement } from "react";
import { afterEach, describe, expect, it } from "vitest";
import { ServicesProvider } from "../services";
import { LegendGlyph } from "./FeatureGlyph";
import { legendGlyphSpec } from "./glyphSpec";
import { glyphTemplate } from "./glyphTemplate";
import { MarkerGlyph } from "./MarkerGlyph";
import { markerGlyphTemplate } from "./markerGlyphTemplate";
import { ShapeGlyph } from "./ShapeGlyph";
import { shapeGlyphTemplate } from "./shapeGlyphTemplate";

const { edge, halo } = tokenValues.dataMarker;
const hosts: HTMLElement[] = [];

function drawLit(template: TemplateResult): HTMLElement {
  const host = document.createElement("div");
  document.body.append(host);
  hosts.push(host);
  renderLit(template, host);
  return host;
}

function drawReact(ui: ReactElement): HTMLElement {
  const messages = new FakeMessageCatalogue();
  return renderReact(ui, {
    wrapper: ({ children }) => (
      <ServicesProvider services={createFakeServices({ messages })}>
        {children}
      </ServicesProvider>
    ),
  }).container;
}

/**
 * The element tree as text, attributes sorted and comments left out, with each
 * hatch id named by the order it first appears in (`HATCH1`, `HATCH2`), so a
 * Lit drawing and a React drawing compare by what they put on the page: the
 * ids need not be equal, but each `url(#...)` must point at the same pattern
 * as in the other drawing, and no two patterns may share one.
 */
function canon(node: Node, ids: Map<string, string>): string {
  if (node.nodeType === Node.TEXT_NODE) {
    return node.textContent ?? "";
  }
  if (!(node instanceof Element)) {
    return "";
  }
  const named = (value: string) =>
    value.replace(/mapcairn-hatch-[\w-]+/g, (id) => {
      if (!ids.has(id)) {
        ids.set(id, `HATCH${ids.size + 1}`);
      }
      return ids.get(id) ?? id;
    });
  const attributes = [...node.attributes]
    .map(({ name, value }) => `${name}="${named(value)}"`)
    .sort()
    .join(" ");
  const children = [...node.childNodes]
    .map((child) => canon(child, ids))
    .join("");
  return `<${node.tagName} ${attributes}>${children}</${node.tagName}>`;
}

const canonOf = (host: HTMLElement) => {
  const ids = new Map<string, string>();
  return [...host.childNodes].map((child) => canon(child, ids)).join("");
};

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

  it("draws each shape as its own element", () => {
    expect(draw("circle").querySelector("g > circle")).not.toBeNull();
    expect(draw("square").querySelector("g > rect")).not.toBeNull();
    expect(draw("diamond").querySelector("g > polygon")).not.toBeNull();
    expect(draw("triangle").querySelector("g > polygon")).not.toBeNull();
  });
});

describe("a Lit glyph and the React one", () => {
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

  it.each(entries)("draw $label alike", (entry) => {
    const lit = canonOf(
      drawLit(glyphTemplate(legendGlyphSpec(entry), patternId)),
    );
    const react = canonOf(drawReact(<LegendGlyph entry={entry} />));

    expect(lit).toBe(react);
    expect(lit).toContain("<svg");
  });

  it("draw a hatched glyph alike, down to which pattern its fill refers to", () => {
    const lit = canonOf(
      drawLit(
        shapeGlyphTemplate(
          { swatch: "area", colour: "blue", pattern: "dots" },
          patternId,
        ),
      ),
    );

    expect(lit).toContain('id="HATCH1"');
    expect(lit).toContain('fill="url(#HATCH1)"');
  });

  it("draw a shape by its own template alike", () => {
    const lit = canonOf(
      drawLit(
        shapeGlyphTemplate(
          { swatch: "area", colour: "blue", pattern: "dots", width: 3 },
          patternId,
        ),
      ),
    );
    const react = canonOf(
      drawReact(
        <ShapeGlyph swatch="area" colour="blue" pattern="dots" width={3} />,
      ),
    );

    expect(lit).toBe(react);
  });

  it("draw a marker by its own template alike", () => {
    const lit = canonOf(
      drawLit(
        markerGlyphTemplate({ shape: "triangle", colour: "blue", radius: 7 }),
      ),
    );
    const react = canonOf(
      drawReact(<MarkerGlyph shape="triangle" colour="blue" radius={7} />),
    );

    expect(lit).toBe(react);
  });
});
