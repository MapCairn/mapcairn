// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import {
  createFakeServices,
  FakeMessageCatalogue,
  type LegendEntry,
  SAMPLE_ALERT_LAYER,
  SAMPLE_AREA_LAYER,
  SAMPLE_LINE_LAYER,
} from "@mapcairn/core";
import { render as renderBare } from "@testing-library/react";
import type { ReactElement, ReactNode } from "react";
import { describe, expect, it } from "vitest";
import { ServicesProvider } from "../services";
import { LegendGlyph } from "./FeatureGlyph";
import { featureClass } from "./glyphSpec";

const catalogue = new FakeMessageCatalogue();

function withServices({ children }: { children: ReactNode }) {
  return (
    <ServicesProvider services={createFakeServices()}>
      {children}
    </ServicesProvider>
  );
}

function render(ui: ReactElement) {
  return renderBare(ui, { wrapper: withServices });
}

describe("featureClass", () => {
  it("gives the words for a point's colour", () => {
    expect(featureClass(SAMPLE_ALERT_LAYER, { level: "Red" }, catalogue)).toBe(
      "Red alert",
    );
  });

  it("gives the words for a polygon's or line's class", () => {
    expect(featureClass(SAMPLE_AREA_LAYER, { density: 150 }, catalogue)).toBe(
      "100 to 200 per km²",
    );
    expect(featureClass(SAMPLE_LINE_LAYER, { kind: "side" }, catalogue)).toBe(
      "Side route",
    );
  });
});

describe("LegendGlyph", () => {
  const base: LegendEntry = {
    label: "Entry",
    colour: "blue",
    shape: "diamond",
    radius: 6,
  };

  it("draws a marker entry as a marker, and area or line entries as swatches", () => {
    expect(
      render(<LegendGlyph entry={base} />).container.querySelector("svg g"),
    ).not.toBeNull();
    const area = render(
      <LegendGlyph entry={{ ...base, swatch: "area", pattern: "dots" }} />,
    ).container;
    expect(area.querySelector("svg")).toHaveAttribute("data-pattern", "dots");
    const line = render(
      <LegendGlyph entry={{ ...base, swatch: "line", width: 4 }} />,
    ).container;
    expect(line.querySelector("[data-part='line']")).toHaveAttribute(
      "stroke-width",
      "4",
    );
  });
});
