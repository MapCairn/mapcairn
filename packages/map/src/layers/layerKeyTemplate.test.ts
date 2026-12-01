// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import {
  FakeMessageCatalogue,
  legendFor,
  SAMPLE_ALERT_LAYER,
  SAMPLE_AREA_LAYER,
  SAMPLE_HEATMAP_LAYER,
  SAMPLE_TILE_LAYER,
} from "@mapcairn/core";
import { render } from "lit";
import { afterEach, describe, expect, it } from "vitest";
import { legend, legendEntry, legendLabel } from "./Layers.css";
import { layerKeyTemplate } from "./layerKeyTemplate";

const messages = new FakeMessageCatalogue();
const hosts: HTMLElement[] = [];

function draw(
  definition: Parameters<typeof legendFor>[0],
  options: { label?: string; testId?: string; patternPrefix?: string } = {},
): HTMLElement {
  const host = document.createElement("div");
  document.body.append(host);
  hosts.push(host);
  render(
    layerKeyTemplate({
      entries: legendFor(definition, messages).entries,
      label: options.label ?? "Key for Sample alerts",
      testId: options.testId ?? "key-alerts",
      patternPrefix: options.patternPrefix ?? "key",
    }),
    host,
  );
  return host;
}

describe("layerKeyTemplate", () => {
  afterEach(() => {
    for (const host of hosts.splice(0)) {
      host.remove();
    }
  });

  it("is a list named by the caller, with the words and a glyph for each entry", () => {
    const host = draw(SAMPLE_ALERT_LAYER);

    const list = host.querySelector("ul") as HTMLUListElement;
    expect(list.getAttribute("aria-label")).toBe("Key for Sample alerts");
    expect(list.getAttribute("data-testid")).toBe("key-alerts");
    expect(list.className).toBe(legend);
    const entries = legendFor(SAMPLE_ALERT_LAYER, messages).entries;
    expect(entries.length).toBeGreaterThan(1);
    const rows = [...list.children] as HTMLElement[];
    expect(rows.map((row) => row.textContent?.trim())).toEqual(
      entries.map((entry) => entry.label),
    );
    for (const row of rows) {
      expect(row.localName).toBe("li");
      expect(row.className).toBe(legendEntry);
      expect(row.querySelector("svg")).not.toBeNull();
      expect(row.querySelector(`.${legendLabel}`)).not.toBeNull();
    }
  });

  it("names a heatmap's steps in words", () => {
    const host = draw(SAMPLE_HEATMAP_LAYER);

    const rows = [...host.querySelectorAll("li")];
    expect(rows.map((row) => row.textContent)).toEqual(
      SAMPLE_HEATMAP_LAYER.heatmap.words,
    );
  });

  it("draws nothing for a layer whose definition has no key", () => {
    const host = draw(SAMPLE_TILE_LAYER);

    expect(host.querySelector("ul")).toBeNull();
    expect(host.textContent).toBe("");
  });

  it("gives each hatched glyph a pattern of its own, from the prefix", () => {
    const host = draw(SAMPLE_AREA_LAYER, { patternPrefix: "item-7" });

    const patterns = [...host.querySelectorAll("pattern")].map(
      (pattern) => pattern.id,
    );
    expect(patterns.length).toBeGreaterThan(0);
    for (const id of patterns) {
      expect(id.startsWith("item-7-")).toBe(true);
    }
    expect(new Set(patterns).size).toBe(patterns.length);
    for (const use of host.querySelectorAll('[data-part="hatch"]')) {
      expect(patterns).toContain(
        (use.getAttribute("fill") as string).slice(5, -1),
      );
    }
  });
});
