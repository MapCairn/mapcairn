// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import {
  createFormatterRegistry,
  FakeMessageCatalogue,
  SAMPLE_ALERT_LAYER,
  SAMPLE_IDENTIFY_LAYER,
  samplePoint,
} from "@mapcairn/core";
import { screen, within } from "@testing-library/dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import { mountElement, unmountElements } from "../elementTestUtils";
import { definePrivateElements } from "../lit/elements";
import type { DataLayerState } from "./dataLayers";
import type { FeatureChoicesElement } from "./FeatureChoicesElement";
import {
  type FeatureChoicesView,
  featureChoicesView,
} from "./featureChoicesView";
import { hatchPrefix } from "./glyphGeometry";
import * as styles from "./Layers.css";

const tags = definePrivateElements();
const messages = new FakeMessageCatalogue();

function viewOf(): FeatureChoicesView {
  return featureChoicesView({
    choices: [
      {
        layer: { definition: SAMPLE_ALERT_LAYER } as DataLayerState,
        feature: samplePoint("a", { title: "Alert A", level: "Red" }),
      },
      {
        layer: { definition: SAMPLE_IDENTIFY_LAYER } as DataLayerState,
        feature: samplePoint("b", { title: "Gauge 5" }),
      },
    ],
    formatters: createFormatterRegistry(),
    messages,
    now: Date.UTC(2026, 10, 9, 12),
  });
}

let made = 0;

async function mountList(
  properties: { view?: FeatureChoicesView | null; labelledBy?: string } = {},
): Promise<FeatureChoicesElement> {
  made += 1;
  const element = document.createElement(
    tags.featureChoices,
  ) as FeatureChoicesElement;
  element.labelledBy = properties.labelledBy ?? `panel-title-${made}`;
  element.view = properties.view === undefined ? viewOf() : properties.view;
  return mountElement(element);
}

describe("the private feature choices element", () => {
  afterEach(unmountElements);

  it("is a region named by the panel's title, with no heading or close button of its own, drawn in the light DOM", async () => {
    const title = document.createElement("h2");
    title.id = "title-of-the-list";
    title.textContent = "2 features here";
    document.body.append(title);
    const element = await mountList({ labelledBy: title.id });

    const list = screen.getByTestId("feature-choices");
    expect(list.localName).toBe("section");
    expect(list.parentElement).toBe(element);
    expect(list.className).toBe(styles.card);
    expect(screen.getByRole("region", { name: "2 features here" })).toBe(list);
    expect(within(element).queryByRole("heading")).toBeNull();
    expect(screen.queryByTestId("feature-choices-close")).toBeNull();
    expect(element.shadowRoot).toBeNull();
    expect(element.querySelector("[style]")).toBeNull();
    title.remove();
  });

  it("says the hint and lists a row for each feature, with its title, its layer and the hidden words", async () => {
    const view = viewOf();
    const element = await mountList({ view });

    expect(element.textContent).toContain(view.hint);
    const rows = screen.getAllByTestId("feature-choices-row");
    expect(rows).toHaveLength(2);
    expect(rows[0]?.closest("li")?.className).toBe(styles.rowItem);
    expect(rows[0]?.className).toBe(styles.row);
    expect(rows[0]?.getAttribute("type")).toBe("button");
    expect(rows[0]?.textContent).toContain("Alert A");
    expect(rows[0]?.textContent).toContain("Sample alerts");
    expect(rows[0]?.textContent).toContain(view.openDetails);
    expect(rows[1]?.textContent).toContain("Gauge 5");
    expect(rows[1]?.textContent).toContain(SAMPLE_IDENTIFY_LAYER.name);
  });

  it("gives a feed's row a glyph and a row for a feature found by a tap none", async () => {
    await mountList();
    const rows = screen.getAllByTestId("feature-choices-row");

    expect(rows[0]?.querySelector("svg")).not.toBeNull();
    expect(rows[1]?.querySelector("svg")).toBeNull();
  });

  it("reports the position of the row a person chose, and no other", async () => {
    const element = await mountList();
    const choose = vi.fn();
    element.choose = choose;
    const rows = screen.getAllByTestId("feature-choices-row");

    rows[1]?.click();
    expect(choose).toHaveBeenCalledExactlyOnceWith(1);
    rows[0]?.click();
    expect(choose).toHaveBeenLastCalledWith(0);
  });

  it("does nothing, and does not throw, when the parent has set no callback", async () => {
    await mountList();

    expect(() => {
      screen.getAllByTestId("feature-choices-row")[0]?.click();
    }).not.toThrow();
  });

  it("draws nothing without a view, and draws the list once it has one", async () => {
    const element = await mountList({ view: null });
    expect(screen.queryByTestId("feature-choices")).toBeNull();

    element.view = viewOf();
    await element.updateComplete;

    expect(screen.getByTestId("feature-choices")).toBeTruthy();
  });

  it("keeps the rows the person left alone when the list is drawn again", async () => {
    const element = await mountList();
    const [first] = screen.getAllByTestId("feature-choices-row");

    element.view = { ...viewOf() };
    await element.updateComplete;

    expect(screen.getAllByTestId("feature-choices-row")[0]).toBe(first);
  });

  it("gives each hatched glyph in a list an id of its own, from the id of the title that names it", async () => {
    const hatched: FeatureChoicesView = {
      ...viewOf(),
      rows: ["x", "y"].map((key) => ({
        key,
        title: key,
        layerName: "Areas",
        glyph: {
          kind: "shape",
          swatch: "area",
          colour: "blue",
          pattern: "dots",
        },
      })),
    };
    const element = await mountList({ view: hatched, labelledBy: ":r9:" });

    const ids = [...element.querySelectorAll("pattern")].map(({ id }) => id);
    expect(new Set(ids).size).toBe(2);
    for (const id of ids) {
      expect(id.startsWith(hatchPrefix(":r9:"))).toBe(true);
    }
  });

  it("is defined once however often it is asked, under a numbered name", () => {
    expect(definePrivateElements().featureChoices).toBe(tags.featureChoices);
    expect(tags.featureChoices).toMatch(/^mapcairn-feature-choices-\d+$/);
  });
});
