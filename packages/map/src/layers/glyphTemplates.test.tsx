// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import {
  createFakeServices,
  FakeMessageCatalogue,
  type LayerDefinition,
  type LegendEntry,
  legendFor,
  SAMPLE_ALERT_LAYER,
  SAMPLE_AREA_LAYER,
  SAMPLE_HEATMAP_LAYER,
  SAMPLE_LINE_LAYER,
  SAMPLE_TILE_LAYER,
} from "@mapcairn/core";
import { tokenValues } from "@mapcairn/theme";
import { render as renderReact } from "@testing-library/react";
import { type nothing, render as renderLit, type TemplateResult } from "lit";
import type { ReactElement } from "react";
import { afterEach, describe, expect, it } from "vitest";
import { ServicesProvider } from "../services";
import { LegendGlyph } from "./FeatureGlyph";
import type { GlyphSpec } from "./glyphSpec";
import { glyphTemplate } from "./glyphTemplate";
import { LayerKey } from "./LayerKey";
import { layerKeyTemplate } from "./layerKeyTemplate";
import { MarkerGlyph } from "./MarkerGlyph";
import { markerGlyphTemplate } from "./markerGlyphTemplate";
import { ShapeGlyph } from "./ShapeGlyph";
import { shapeGlyphTemplate } from "./shapeGlyphTemplate";

const { edge, halo } = tokenValues.dataMarker;
const hosts: HTMLElement[] = [];

function drawLit(template: TemplateResult | typeof nothing): HTMLElement {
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
 * The element tree as text, attributes sorted and comments left out, with every
 * hatch id made equal, so a Lit drawing and a React drawing compare by what
 * they put on the page.
 */
function canon(node: Node): string {
  if (node.nodeType === Node.TEXT_NODE) {
    return node.textContent ?? "";
  }
  if (!(node instanceof Element)) {
    return "";
  }
  const attributes = [...node.attributes]
    .map(
      ({ name, value }) =>
        `${name}="${value.replace(/mapcairn-hatch-[\w-]+/g, "HATCH")}"`,
    )
    .sort()
    .join(" ");
  const children = [...node.childNodes].map(canon).join("");
  return `<${node.tagName} ${attributes}>${children}</${node.tagName}>`;
}

const canonOf = (host: HTMLElement) => [...host.childNodes].map(canon).join("");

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
    const spec: GlyphSpec =
      entry.swatch === "area" || entry.swatch === "line"
        ? {
            kind: "shape",
            swatch: entry.swatch,
            colour: entry.colour,
            pattern: entry.pattern,
            dash: entry.dash,
            width: entry.width,
          }
        : {
            kind: "marker",
            shape: entry.shape,
            colour: entry.colour,
            radius: entry.radius,
          };

    const lit = canonOf(drawLit(glyphTemplate(spec, patternId)));
    const react = canonOf(drawReact(<LegendGlyph entry={entry} />));

    expect(lit).toBe(react);
    expect(lit).toContain("<svg");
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

describe("layerKeyTemplate", () => {
  const messages = new FakeMessageCatalogue();
  const entriesOf = (definition: LayerDefinition) =>
    legendFor(definition, messages).entries;
  const draw = (
    definition: LayerDefinition,
    options: Partial<Parameters<typeof layerKeyTemplate>[0]> = {},
  ) =>
    drawLit(
      layerKeyTemplate({
        entries: entriesOf(definition),
        label: "Key for Sample alerts",
        testId: "key-alerts",
        idPrefix: "mapcairn-hatch-key",
        ...options,
      }),
    );

  it("is a list named by the caller, with a glyph and the words for each entry", () => {
    const host = draw(SAMPLE_ALERT_LAYER);
    const list = host.querySelector("ul");
    const rows = [...host.querySelectorAll("li")];

    expect(list?.getAttribute("aria-label")).toBe("Key for Sample alerts");
    expect(list?.getAttribute("data-testid")).toBe("key-alerts");
    expect(rows.length).toBeGreaterThan(1);
    expect(rows.map((row) => row.textContent?.trim())).toEqual(
      entriesOf(SAMPLE_ALERT_LAYER).map((entry) => entry.label),
    );
    for (const row of rows) {
      expect(row.querySelector("svg")).not.toBeNull();
    }
  });

  it("names a heatmap's steps in words", () => {
    const host = draw(SAMPLE_HEATMAP_LAYER);

    expect(
      [...host.querySelectorAll("li")].map((row) => row.textContent),
    ).toEqual(SAMPLE_HEATMAP_LAYER.heatmap.words);
  });

  it("draws nothing for a layer whose definition has no key", () => {
    const host = draw(SAMPLE_TILE_LAYER);

    expect(host.querySelector("ul")).toBeNull();
    expect(host.textContent?.trim()).toBe("");
  });

  it("arranges the rows side by side by default and one to a line when stacked", () => {
    const wrapped = draw(SAMPLE_ALERT_LAYER);
    const stacked = draw(SAMPLE_ALERT_LAYER, { layout: "stacked" });

    expect(stacked.querySelector("ul")?.className).not.toBe(
      wrapped.querySelector("ul")?.className,
    );
    expect(stacked.querySelector("li")?.className).not.toBe(
      wrapped.querySelector("li")?.className,
    );
  });

  it("gives every hatched row its own pattern id under the prefix", () => {
    const host = draw(SAMPLE_AREA_LAYER, { idPrefix: "mapcairn-hatch-k1" });
    const ids = [...host.querySelectorAll("pattern")].map(({ id }) => id);

    expect(ids.length).toBeGreaterThan(1);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) {
      expect(id.startsWith("mapcairn-hatch-k1")).toBe(true);
    }
    for (const hatch of host.querySelectorAll("[data-part='hatch']")) {
      const ref = hatch.getAttribute("fill")?.slice(5, -1);
      expect(host.querySelectorAll(`[id="${ref}"]`)).toHaveLength(1);
    }
  });

  it("keeps a long translated interval unit in both layouts", () => {
    const sourceColour = SAMPLE_AREA_LAYER.style.colour;
    if (sourceColour.kind !== "intervals") {
      throw new Error("The sample area layer must use intervals.");
    }
    const definition = {
      ...SAMPLE_AREA_LAYER,
      style: {
        ...SAMPLE_AREA_LAYER.style,
        colour: {
          ...sourceColour,
          unit: { key: "sample.area.unit", text: " per km²" },
        },
      },
    };
    const unit = ` ${"translatedunit".repeat(12)}`;
    const translated = new FakeMessageCatalogue({
      layerTemplates: { "sample.area.unit": unit },
    });

    for (const layout of ["wrap", "stacked"] as const) {
      const host = drawLit(
        layerKeyTemplate({
          entries: legendFor(definition, translated).entries,
          label: "Key",
          testId: "k",
          idPrefix: "mapcairn-hatch-t",
          layout,
        }),
      );
      expect(host.querySelector("li")?.textContent).toContain(unit);
    }
  });

  it.each([
    ["an alert layer", SAMPLE_ALERT_LAYER],
    ["an area layer", SAMPLE_AREA_LAYER],
    ["a line layer", SAMPLE_LINE_LAYER],
    ["a heatmap layer", SAMPLE_HEATMAP_LAYER],
  ] as const)(
    "draws %s as the React key does, wrapped and stacked",
    (_, definition) => {
      for (const layout of ["wrap", "stacked"] as const) {
        const lit = draw(definition, { layout });
        const react = drawReact(
          <LayerKey
            definition={definition}
            label="Key for Sample alerts"
            testId="key-alerts"
            layout={layout}
          />,
        );

        expect(canonOf(lit)).toBe(canonOf(react));
        expect(canonOf(lit)).toContain("<UL");
      }
    },
  );
});
