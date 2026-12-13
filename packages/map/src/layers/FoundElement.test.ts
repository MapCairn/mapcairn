// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import {
  createFormatterRegistry,
  FakeMapAdapter,
  FakeMessageCatalogue,
  SAMPLE_ALERT_LAYER,
  SAMPLE_IDENTIFY_LAYER,
  SAMPLE_TILE_LAYER,
  samplePoint,
} from "@mapcairn/core";
import { afterEach, describe, expect, it, vi } from "vitest";
import { elementHost } from "../panels/Section/Section.css";
import type { DataLayers } from "./dataLayers";
import { FeatureCardElement } from "./FeatureCardElement";
import { FeatureChoicesElement } from "./FeatureChoicesElement";
import { defineFound, FoundElement } from "./FoundElement";
import type { FeatureSelectionState } from "./featureSelectionState";
import { alert, gauge, layerOf, layersStates } from "./layersTestUtils";
import type { DetailState, SelectedFeature } from "./layerTypes";
import type { RevealGeometry } from "./reveal";

const PHONE: RevealGeometry = {
  layout: "sheet",
  viewport: { width: 800, height: 600 },
  panelEdge: null,
};

const layersState = layersStates(() => vi.fn());
const messages = new FakeMessageCatalogue();
const formatters = createFormatterRegistry();

type Properties = Partial<
  Pick<
    FoundElement,
    | "layers"
    | "messages"
    | "formatters"
    | "geometry"
    | "labelledBy"
    | "map"
    | "announce"
    | "onShowOnMap"
    | "selection"
  >
>;

async function mount(properties: Properties = {}): Promise<FoundElement> {
  const element = document.createElement(defineFound()) as FoundElement;
  Object.assign(element, {
    labelledBy: "panel-title",
    messages,
    formatters,
    geometry: PHONE,
    ...properties,
  });
  document.body.append(element);
  await element.updateComplete;
  return element;
}

async function update(
  element: FoundElement,
  properties: Properties,
): Promise<void> {
  Object.assign(element, properties);
  await element.updateComplete;
}

const byTestId = (testId: string) =>
  document.querySelector<HTMLElement>(`[data-testid='${testId}']`);
const get = (testId: string) => byTestId(testId) as HTMLElement;
const all = (testId: string) => [
  ...document.querySelectorAll<HTMLElement>(`[data-testid='${testId}']`),
];
const card = () => get("feature-card").parentElement as FeatureCardElement;
const list = () =>
  get("feature-choices").parentElement as FeatureChoicesElement;

afterEach(() => {
  document.body.replaceChildren();
  vi.restoreAllMocks();
});

describe("FoundElement", () => {
  it("draws nothing until it has both the layers and the words, and nothing while nothing is found", async () => {
    const element = await mount();
    expect(element.querySelector("*")).toBeNull();

    await update(element, {
      layers: layersState([], { selected: alert }),
      messages: null,
    });
    expect(element.querySelector("*")).toBeNull();

    await update(element, { messages, layers: layersState([]) });
    expect(element.querySelector("*")).toBeNull();
  });

  it("lays the card out as if it added no box, named by the title it is given", async () => {
    await mount({ layers: layersState([], { selected: alert }) });

    expect(card().className).toBe(elementHost);
    expect(get("feature-card").getAttribute("aria-labelledby")).toBe(
      "panel-title",
    );
  });

  it("draws neither card nor list again for a new state that changes nothing they read", async () => {
    for (const open of [{ selected: alert }, { choices: [alert, gauge] }]) {
      const layers = layersState([], open);
      const draws = [FeatureCardElement, FeatureChoicesElement].map((type) =>
        vi.spyOn(type.prototype as unknown as { render(): unknown }, "render"),
      );
      const element = await mount({ layers });
      const drawn = draws.map((draw) => draw.mock.calls.length);

      await update(element, { layers: { ...layers } });
      await update(element, { geometry: { ...PHONE } });

      expect(draws.map((draw) => draw.mock.calls.length)).toEqual(drawn);
      vi.restoreAllMocks();
      element.remove();
    }
  });

  it("draws a card and a list again with the formatters it is handed", async () => {
    const element = await mount({
      layers: layersState([], { selected: alert }),
    });
    const before = card().view;

    await update(element, { formatters: createFormatterRegistry() });
    expect(card().view).not.toBe(before);

    await update(element, {
      layers: layersState([], { choices: [alert, gauge] }),
    });
    const rows = list().view;
    await update(element, { formatters: createFormatterRegistry() });
    expect(list().view).not.toBe(rows);
  });

  describe("the feature card", () => {
    const open = (more: Partial<DataLayers> = {}) =>
      layersState([layerOf(SAMPLE_ALERT_LAYER)], { selected: alert, ...more });

    it("shows its feature on the map", async () => {
      const layers = open();
      const map = new FakeMapAdapter();
      const onShowOnMap = vi.fn();
      await mount({ layers, map, onShowOnMap });

      get("feature-card-show").click();

      expect(layers.select).toHaveBeenCalledExactlyOnceWith(
        SAMPLE_ALERT_LAYER.id,
        "a",
      );
      expect(map.getView().center.lat).toBeCloseTo(20);
      expect(onShowOnMap).toHaveBeenCalledOnce();
    });

    it("asks for the affected area of this feature, and hides it once it is shown", async () => {
      const idle = open();
      const element = await mount({ layers: idle });
      get("feature-card-detail").click();
      expect(idle.showDetail).toHaveBeenCalledExactlyOnceWith(
        SAMPLE_ALERT_LAYER.id,
        "a",
      );
      expect(idle.hideDetail).not.toHaveBeenCalled();

      const detail: DetailState = {
        layerId: SAMPLE_ALERT_LAYER.id,
        featureId: "a",
        status: "shown",
        shapes: [],
      };
      const shown = open({ detail });
      await update(element, { layers: shown });
      get("feature-card-detail").click();
      expect(shown.hideDetail).toHaveBeenCalledOnce();
      expect(shown.showDetail).not.toHaveBeenCalled();
    });

    it.each([
      ["feature", { featureId: "other" }],
      ["layer", { layerId: "other" }],
    ])("ignores the affected area of another %s", async (_name, other) => {
      await mount({
        layers: open({
          detail: {
            layerId: SAMPLE_ALERT_LAYER.id,
            featureId: "a",
            status: "loading",
            shapes: [],
            ...other,
          },
        }),
      });

      expect(get("feature-card-detail").hasAttribute("aria-busy")).toBe(false);
    });

    describe("the Select toggle", () => {
      const REF = { layerId: SAMPLE_ALERT_LAYER.id, featureId: "a" };
      const selectionOf = (
        refs: readonly (typeof REF)[],
      ): FeatureSelectionState => ({
        entries: refs.map((ref) => ({ status: "not-shown", ref })),
        limit: 5,
        selecting: false,
        setSelecting: vi.fn(),
        toggle: vi.fn(),
        add: vi.fn(),
        remove: vi.fn(),
        clear: vi.fn(),
      });

      it("is left out without a selection", async () => {
        const element = await mount({ layers: open() });
        expect(byTestId("feature-card-select")).toBeNull();
        await update(element, { selection: null });
        expect(byTestId("feature-card-select")).toBeNull();
      });

      it("toggles this feature in the selection, and says whether it is in it", async () => {
        const selection = selectionOf([]);
        const element = await mount({ layers: open(), selection });
        expect(get("feature-card-select").getAttribute("aria-pressed")).toBe(
          "false",
        );

        get("feature-card-select").click();
        expect(selection.toggle).toHaveBeenCalledExactlyOnceWith(REF);

        await update(element, { selection: selectionOf([REF]) });
        expect(get("feature-card-select").getAttribute("aria-pressed")).toBe(
          "true",
        );
        await update(element, {
          selection: selectionOf([{ ...REF, featureId: "other" }]),
        });
        expect(get("feature-card-select").getAttribute("aria-pressed")).toBe(
          "false",
        );
      });

      it("is left out of a card of what a tile layer found, which is not a feed layer's feature", async () => {
        await mount({
          layers: open({
            selected: {
              layer: layerOf(SAMPLE_IDENTIFY_LAYER),
              feature: samplePoint("a", { title: "Gauge" }),
            },
          }),
          selection: selectionOf([]),
        });
        expect(byTestId("feature-card")).not.toBeNull();
        expect(byTestId("feature-card-select")).toBeNull();
      });
    });

    it("is not drawn for a layer whose features have no card", async () => {
      await mount({
        layers: open({
          selected: {
            layer: layerOf(SAMPLE_TILE_LAYER),
            feature: samplePoint("a"),
          },
        }),
      });
      expect(byTestId("feature-card")).toBeNull();
    });

    it("is a fresh element once it has been closed, so nothing of the earlier card is kept", async () => {
      const element = await mount({ layers: open() });
      const first = card();
      await update(element, {
        layers: layersState([layerOf(SAMPLE_ALERT_LAYER)]),
      });
      await update(element, { layers: open() });

      expect(card()).not.toBe(first);
    });
  });

  describe("the list of features found together", () => {
    const found = (choices: readonly SelectedFeature[] = [alert, gauge]) =>
      layersState([layerOf(SAMPLE_ALERT_LAYER)], { choices });

    it("opens the card of the row chosen, with focus and keeping the list to go back to", async () => {
      const layers = found();
      await mount({ layers });

      all("feature-choices-row")[1]?.click();
      all("feature-choices-row")[0]?.click();

      expect(layers.select.mock.calls).toEqual([
        [SAMPLE_IDENTIFY_LAYER.id, "b", { focus: true, keepChoices: true }],
        [SAMPLE_ALERT_LAYER.id, "a", { focus: true, keepChoices: true }],
      ]);
    });

    it("ignores a row that is no longer there", async () => {
      const layers = found();
      await mount({ layers });

      list().choose?.(9);

      expect(layers.select).not.toHaveBeenCalled();
    });

    it("names each feature's layer from a key, and isolates each title", async () => {
      const named = (name: string): SelectedFeature => ({
        layer: layerOf({ ...SAMPLE_ALERT_LAYER, name }),
        feature: samplePoint("a", { title: "Brand", level: "Green" }),
      });
      await mount({
        messages: new FakeMessageCatalogue({
          overrides: { "basemap.osm.name": "Brandwaarskuwings" },
        }),
        layers: found([named("basemap.osm.name"), named("Plain layer")]),
      });

      const rows = all("feature-choices-row");
      expect(rows[0]).toHaveTextContent("Brandwaarskuwings");
      expect(rows[1]).toHaveTextContent("Plain layer");
      expect(rows[0]?.querySelector("bdi")).not.toBeNull();
      expect(rows[0]?.querySelector("bdi")).not.toHaveAttribute("dir");
    });
  });

  describe("answering a tap", () => {
    const tapped = (more: Partial<DataLayers> = {}) =>
      layersState([layerOf(SAMPLE_ALERT_LAYER)], {
        selected: alert,
        focusPending: true,
        ...more,
      });

    it("consumes it and asks for focus on what names the card", async () => {
      const layers = tapped();
      const focus = vi.fn();
      const element = await mount({ layers });
      expect(layers.consumeFocus).not.toHaveBeenCalled();

      element.answerTap(focus);

      expect(layers.consumeFocus).toHaveBeenCalledOnce();
      expect(focus).toHaveBeenCalledOnce();
    });

    it("asks for focus for the list a tap found, and moves no map", async () => {
      const map = new FakeMapAdapter();
      const pan = vi.spyOn(map, "panBy");
      const focus = vi.fn();
      const element = await mount({
        layers: tapped({ selected: null, choices: [alert, gauge] }),
        map,
      });

      element.answerTap(focus);

      expect(focus).toHaveBeenCalledOnce();
      expect(pan).not.toHaveBeenCalled();
    });

    it("pans a point the sheet would hide", async () => {
      const map = new FakeMapAdapter();
      map.setView({ center: { lat: 20, lng: 10 }, zoom: 5 });
      const pan = vi.spyOn(map, "panBy");
      const element = await mount({ layers: tapped(), map });

      element.answerTap(vi.fn());

      expect(pan).toHaveBeenCalledExactlyOnceWith(0, 150);
    });

    it.each([
      ["no tap asks", tapped({ focusPending: false }), PHONE],
      [
        "the side panel has not said where it ends",
        tapped(),
        { ...PHONE, layout: "panel" } as const,
      ],
    ])("does nothing while %s", async (_name, layers, geometry) => {
      const map = new FakeMapAdapter();
      const pan = vi.spyOn(map, "panBy");
      const focus = vi.fn();
      const element = await mount({ layers, geometry, map });

      element.answerTap(focus);

      expect(layers.consumeFocus).not.toHaveBeenCalled();
      expect(focus).not.toHaveBeenCalled();
      expect(pan).not.toHaveBeenCalled();
    });

    it("does nothing before it has been handed the layers", async () => {
      const focus = vi.fn();
      const element = await mount();

      element.answerTap(focus);

      expect(focus).not.toHaveBeenCalled();
    });
  });

  it("draws a gauge a tap found, on a layer with no style, as a card too", async () => {
    await mount({ layers: layersState([], { selected: gauge }) });

    expect(byTestId("feature-card")).not.toBeNull();
    expect(byTestId("feature-card-class")).toBeNull();
  });

  it("is defined once, under a name of this copy's own", () => {
    expect(defineFound()).toBe(defineFound());
    expect(customElements.get(defineFound())).toBe(FoundElement);
  });
});
