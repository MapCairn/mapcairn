// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import {
  createFormatterRegistry,
  FakeFileSaver,
  FakeMapAdapter,
  FakeMessageCatalogue,
  formatMessage,
  type LayerDefinition,
  type Message,
  SAMPLE_ALERT_LAYER,
  SAMPLE_FEED_LAYER,
  SAMPLE_IDENTIFY_LAYER,
  SAMPLE_TILE_LAYER,
  SAMPLE_TIME_LAYER,
  samplePoint,
} from "@mapcairn/core";
import { afterEach, describe, expect, it, vi } from "vitest";
import { elementHost } from "../panels/Section/Section.css";
import { CatalogueStatusElement } from "./CatalogueStatusElement";
import { FeatureCardElement } from "./FeatureCardElement";
import { FeatureChoicesElement } from "./FeatureChoicesElement";
import { LayerItemElement } from "./LayerItemElement";
import * as styles from "./Layers.css";
import {
  defineLayersSection,
  LayersSectionElement,
} from "./LayersSectionElement";
import type {
  DataLayerState,
  DetailState,
  SelectedFeature,
} from "./layerTypes";
import type { RevealGeometry } from "./reveal";
import { TurnOffRowElement } from "./TurnOffRowElement";
import type { DataLayers } from "./useDataLayers";

const NOW = Date.UTC(2026, 10, 9, 12);
const MINUTE = 60_000;
const PHONE: RevealGeometry = {
  layout: "sheet",
  viewport: { width: 800, height: 600 },
  panelEdge: null,
};
const SAVABLE: LayerDefinition = { ...SAMPLE_FEED_LAYER, saveFeatures: true };
const FEATURES = [
  samplePoint("a", { title: "Alpha" }, [10, 20]),
  samplePoint("b", { title: "Beta" }, [30, 40]),
];

function layerOf(
  definition: LayerDefinition,
  more: Partial<DataLayerState> = {},
): DataLayerState {
  const features = more.features ?? [];
  return {
    definition,
    enabled: true,
    controls: {},
    status: { kind: "on" },
    features,
    sortId: "",
    sorted: features,
    ...more,
  };
}

const alert: SelectedFeature = {
  layer: layerOf(SAMPLE_ALERT_LAYER),
  feature: samplePoint("a", { title: "Alert A", level: "Red" }, [10, 20]),
};
const gauge: SelectedFeature = {
  layer: layerOf(SAMPLE_IDENTIFY_LAYER),
  feature: samplePoint("b", { title: "Gauge 5" }),
};

const CALLS = [
  "retryCatalogue",
  "consumeFocus",
  "setEnabled",
  "turnOff",
  "undoTurnOff",
  "holdUndo",
  "releaseUndo",
  "setControl",
  "setSort",
  "retry",
  "select",
  "backToChoices",
  "showDetail",
  "hideDetail",
] as const;

type Calls = Record<(typeof CALLS)[number], ReturnType<typeof vi.fn>>;

/** A layers state with a spy for each action. `more` replaces any part of it. */
function layersState(
  layers: readonly DataLayerState[],
  more: Partial<DataLayers> = {},
): DataLayers & Calls {
  const calls = Object.fromEntries(CALLS.map((name) => [name, vi.fn()]));
  return {
    layers,
    catalogue: {
      status: "ready",
      skipped: 0,
      refresh: "idle",
      failed: false,
      awaited: false,
    },
    selected: null,
    choices: null,
    detail: null,
    focusPending: false,
    turnedOff: null,
    now: () => NOW,
    ...calls,
    ...more,
  } as unknown as DataLayers & Calls;
}

const messages = new FakeMessageCatalogue();
const formatters = createFormatterRegistry();
const say = (said: unknown) => formatMessage(messages, said as Message);

type Properties = Partial<
  Pick<
    LayersSectionElement,
    | "layers"
    | "messages"
    | "online"
    | "formatters"
    | "geometry"
    | "showTurnOffAll"
    | "intro"
    | "headingLevel"
    | "map"
    | "reducedMotion"
    | "announce"
    | "saver"
    | "onShowOnMap"
  >
>;

async function mount(
  properties: Properties = {},
  headingId = "layers-heading",
): Promise<LayersSectionElement> {
  const element = document.createElement(
    defineLayersSection(),
  ) as LayersSectionElement;
  Object.assign(element, {
    headingId,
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
  element: LayersSectionElement,
  properties: Properties,
): Promise<void> {
  Object.assign(element, properties);
  await element.updateComplete;
}

const byTestId = <T extends Element = HTMLElement>(testId: string) =>
  document.querySelector<T & HTMLElement>(`[data-testid='${testId}']`);
const get = (testId: string) => byTestId(testId) as HTMLElement;
const all = (testId: string) => [
  ...document.querySelectorAll<HTMLElement>(`[data-testid='${testId}']`),
];
const button = (name: string | RegExp) =>
  [...document.querySelectorAll("button")].find((candidate) => {
    const label =
      candidate.getAttribute("aria-label") ?? candidate.textContent ?? "";
    return typeof name === "string" ? label.trim() === name : name.test(label);
  });
const itemElement = (id: string) =>
  get(`layer-${id}`).firstElementChild as LayerItemElement;
const input = (node: Element, value: string, type = "input") => {
  (node as HTMLInputElement).value = value;
  node.dispatchEvent(new Event(type, { bubbles: true }));
};

afterEach(() => {
  document.body.replaceChildren();
  vi.restoreAllMocks();
});

describe("LayersSectionElement", () => {
  describe("what it draws", () => {
    it("draws nothing until it has both the layers and the words", async () => {
      const element = await mount();
      expect(element.querySelector("*")).toBeNull();

      await update(element, {
        layers: layersState([layerOf(SAMPLE_FEED_LAYER)]),
        messages: null,
      });
      expect(element.querySelector("*")).toBeNull();
      expect(element.heading).toBeNull();
    });

    it("draws nothing for a host with no layers, and the section once a catalogue loads", async () => {
      const element = await mount({ layers: layersState([]) });
      expect(element.querySelector("*")).toBeNull();

      await update(element, {
        layers: layersState([], {
          catalogue: {
            status: "loading",
            skipped: 0,
            refresh: "idle",
            failed: false,
            awaited: true,
          },
        }),
      });
      const section = get("sheet-section-layers");
      expect(section).toHaveAttribute("aria-busy", "true");
      expect(section.getAttribute("aria-labelledby")).toBe("layers-heading");
      expect(element.heading?.localName).toBe("h3");
      expect(element.heading).toHaveTextContent("Layers");
      expect(byTestId("catalogue-status")).toHaveTextContent("Loading layers");
      expect(button(/Turn off all/)).toBeUndefined();
    });

    it("puts each item's element alone in a li of its own, directly in the group's list", async () => {
      await mount({
        layers: layersState([
          layerOf(SAMPLE_FEED_LAYER),
          layerOf(SAMPLE_TILE_LAYER),
        ]),
      });
      for (const id of [SAMPLE_FEED_LAYER.id, SAMPLE_TILE_LAYER.id]) {
        const row = get(`layer-${id}`);
        expect(row.localName).toBe("li");
        expect(row.className).toBe(styles.layerItem);
        expect(row.parentElement?.localName).toBe("ul");
        expect(row.children).toHaveLength(1);
        expect(itemElement(id).localName).toMatch(/^mapcairn-layer-item-/);
      }
    });

    it("lays every element it composes out as if it added no box", async () => {
      const element = await mount({
        layers: layersState([layerOf(SAMPLE_FEED_LAYER)], { selected: alert }),
      });
      const hosts = [
        ...element.querySelectorAll(":scope section > *, li > *, h4 ~ *"),
      ].filter((node) => node.localName.startsWith("mapcairn-"));
      expect(hosts.length).toBeGreaterThanOrEqual(5);
      for (const host of hosts) {
        expect(host.className).toBe(elementHost);
      }
    });

    it("heads its groups and cards one level below its own", async () => {
      const element = await mount({
        headingLevel: 4,
        layers: layersState([layerOf(SAMPLE_FEED_LAYER)], { selected: alert }),
      });
      expect(element.heading?.localName).toBe("h4");
      expect(get("feature-card-heading").localName).toBe("h5");
      expect(
        [...document.querySelectorAll("h5")].map((node) => node.textContent),
      ).toContain("Samples");

      await update(element, {
        layers: layersState([layerOf(SAMPLE_FEED_LAYER)], {
          choices: [alert, gauge],
        }),
      });
      expect(get("feature-choices-heading").localName).toBe("h5");
    });

    it("takes the host's intro and leaves the turn-off actions out when asked", async () => {
      const layers = layersState([layerOf(SAMPLE_FEED_LAYER)]);
      const element = await mount({ layers });
      expect(button(/^Turn off all/)).toBeDefined();
      expect(button("Turn off 1 in Samples")).toBeDefined();

      await update(element, { intro: "Ours.", showTurnOffAll: false });

      expect(get("sheet-section-layers")).toHaveTextContent("Ours.");
      expect(button(/Turn off/)).toBeUndefined();
    });

    it("keeps the ids of two sections on a page apart", async () => {
      const state = () =>
        layersState(
          [
            layerOf(SAMPLE_TIME_LAYER, {
              controls: { time: "2026-11-09t0600", opacity: "0.8" },
            }),
          ],
          { selected: alert },
        );
      await mount({ layers: state() }, "first");
      await mount({ layers: state() }, "second");

      const ids = [...document.querySelectorAll("[id]")].map((node) => node.id);
      expect(ids.length).toBeGreaterThan(4);
      expect(new Set(ids).size).toBe(ids.length);
    });

    it("completes its update only once what it composes has drawn, even an item that draws late", async () => {
      // Lit's own hook for putting a draw off: the item draws a task later.
      const prototype = LayerItemElement.prototype as unknown as {
        scheduleUpdate(): unknown;
      };
      const draw = prototype.scheduleUpdate;
      vi.spyOn(prototype, "scheduleUpdate").mockImplementation(async function (
        this: unknown,
      ) {
        await new Promise((resolve) => setTimeout(resolve, 0));
        return draw.call(this);
      });
      const element = await mount();
      element.layers = layersState([layerOf(SAMPLE_FEED_LAYER)]);

      await element.updateComplete;

      expect(document.querySelector("[role='switch']")).not.toBeNull();
    });

    it("gives each item an id prefix of its own", async () => {
      await mount({
        layers: layersState([
          layerOf(SAMPLE_FEED_LAYER),
          layerOf(SAMPLE_TILE_LAYER),
        ]),
      });
      const first = itemElement(SAMPLE_FEED_LAYER.id).idPrefix;
      expect(first).toContain("layers-heading");
      expect(first).not.toBe(itemElement(SAMPLE_TILE_LAYER.id).idPrefix);
    });
  });

  describe("the elements it composes", () => {
    const state = () =>
      layersState([layerOf(SAMPLE_FEED_LAYER), layerOf(SAMPLE_TILE_LAYER)], {
        selected: alert,
      });
    const composed = () =>
      [...document.querySelectorAll("*")].filter((node) =>
        node.localName.startsWith("mapcairn-"),
      );

    it("are the same nodes, with the same prefixes, when a new state arrives", async () => {
      const element = await mount({ layers: state() });
      const before = composed();
      const prefix = itemElement(SAMPLE_TILE_LAYER.id).idPrefix;

      await update(element, { layers: state() });

      const after = composed();
      expect(after).toHaveLength(before.length);
      after.forEach((node, index) => {
        expect(node).toBe(before[index]);
      });
      expect(itemElement(SAMPLE_TILE_LAYER.id).idPrefix).toBe(prefix);
    });

    const prototypes = {
      item: LayerItemElement,
      card: FeatureCardElement,
      list: FeatureChoicesElement,
      row: TurnOffRowElement,
      status: CatalogueStatusElement,
    };
    const spyOnDraws = () =>
      Object.values(prototypes).map((prototype) =>
        vi.spyOn(
          prototype.prototype as unknown as { render(): unknown },
          "render",
        ),
      );

    it.each([
      ["a card", { selected: alert }],
      ["a list", { choices: [alert, gauge] }],
    ])(
      "are not drawn again when a new state changes nothing they read, with %s open",
      async (_name, open) => {
        const definitions = [layerOf(SAMPLE_FEED_LAYER)];
        const fixed = layersState(definitions, open);
        const draws = spyOnDraws();
        const element = await mount({ layers: fixed });
        const drawn = draws.map((draw) => draw.mock.calls.length);

        await update(element, { layers: { ...fixed } });
        await update(element, { geometry: { ...PHONE } });

        expect(draws.map((draw) => draw.mock.calls.length)).toEqual(drawn);
      },
    );

    it("draw the new words of the list, the catalogue's status and a group's action", async () => {
      const layers = layersState([layerOf(SAMPLE_FEED_LAYER)], {
        choices: [alert, gauge],
        catalogue: {
          status: "ready",
          skipped: 1,
          refresh: "idle",
          failed: false,
          awaited: false,
        },
      });
      const element = await mount({ layers });

      await update(element, {
        messages: new FakeMessageCatalogue({
          overrides: {
            "layers.choices.heading": "{count} hier|{count} hier",
            "describe.layersSkipped": "{count} oorgeslaan|{count} oorgeslaan",
            "layers.turnOff.group":
              "{count} af in {group}|{count} af in {group}",
          },
        }),
      });

      expect(get("feature-choices-heading")).toHaveTextContent("2 hier");
      expect(get("catalogue-skipped")).toHaveTextContent("1 oorgeslaan");
      expect(button("1 af in Samples")).toBeDefined();
    });

    it("draws a card and a list again with the formatters it is handed", async () => {
      const element = await mount({
        layers: layersState([layerOf(SAMPLE_ALERT_LAYER)], { selected: alert }),
      });
      const card = () =>
        get("feature-card").parentElement as FeatureCardElement;
      const before = card().view;

      await update(element, { formatters: createFormatterRegistry() });
      expect(card().view).not.toBe(before);

      const found = layersState([layerOf(SAMPLE_ALERT_LAYER)], {
        choices: [alert, gauge],
      });
      await update(element, { layers: found });
      const list = () =>
        get("feature-choices").parentElement as FeatureChoicesElement;
      const rows = list().view;
      await update(element, { formatters: createFormatterRegistry() });
      expect(list().view).not.toBe(rows);
    });

    it("counts the layers on again in a group's action and the one for all", async () => {
      const second = { ...SAMPLE_FEED_LAYER, id: "second" };
      const element = await mount({
        layers: layersState([
          layerOf(SAMPLE_FEED_LAYER),
          layerOf(second, { enabled: false }),
        ]),
      });
      expect(button("Turn off 1 in Samples")).toBeDefined();

      await update(element, {
        layers: layersState([layerOf(SAMPLE_FEED_LAYER), layerOf(second)]),
      });

      expect(button("Turn off 2 in Samples")).toBeDefined();
      expect(button(/^Turn off all/)).toHaveTextContent("2 on");
    });

    it("draw the new words when the catalogue changes", async () => {
      const element = await mount({ layers: state() });

      await update(element, {
        messages: new FakeMessageCatalogue({
          overrides: {
            "layers.card.close": "Maak toe",
            "layers.turnOff.all": "Alles af",
          },
        }),
      });

      expect(get("feature-card-close")).toHaveAccessibleName("Maak toe");
      expect(button(/^Alles af/)).toBeDefined();
    });

    it("draws the item again when the connection goes, in the words of a failure", async () => {
      const element = await mount({
        online: true,
        layers: layersState([
          layerOf(SAMPLE_FEED_LAYER, {
            status: { kind: "error", error: "network", offline: true },
          }),
        ]),
      });

      await update(element, { online: false });

      expect(get("layer-status-sample-points")).toHaveTextContent(
        "Could not load. You are offline.",
      );
    });

    it("keeps an item's view while the clock moves within the range of its controls, and not past it", async () => {
      let now = NOW;
      const layers = layersState(
        [
          layerOf(SAMPLE_TIME_LAYER, {
            controls: { time: "2026-11-09t0600", opacity: "0.8" },
          }),
        ],
        { now: () => now },
      );
      const element = await mount({ layers });
      const first = itemElement("sample-rain").view;

      now = NOW + 20 * MINUTE;
      await update(element, { layers: { ...layers } });
      expect(itemElement("sample-rain").view).toBe(first);

      now = NOW + 30 * MINUTE;
      await update(element, { layers: { ...layers } });
      expect(itemElement("sample-rain").view).not.toBe(first);
      expect(get("sheet-section-layers")).toHaveTextContent(
        "Newest available: 06:30 UTC",
      );
    });

    it("hands each item the reading direction", async () => {
      const element = await mount({
        layers: layersState([layerOf(SAMPLE_FEED_LAYER)]),
      });
      expect(itemElement(SAMPLE_FEED_LAYER.id).direction).toBe("ltr");

      await update(element, { geometry: { ...PHONE, direction: "rtl" } });

      expect(itemElement(SAMPLE_FEED_LAYER.id).direction).toBe("rtl");
    });
  });

  describe("a layer's actions", () => {
    const sorted = (more: Partial<DataLayerState> = {}) =>
      layerOf(SAMPLE_FEED_LAYER, {
        controls: { window: "day", small: "false" },
        features: FEATURES,
        sorted: FEATURES,
        sortId: "newest",
        ...more,
      });

    it("turns the layer on and off, tries again, and sets a control and a sort by the layer's id", async () => {
      const layers = layersState([
        sorted({ status: { kind: "error", error: "network" } }),
      ]);
      await mount({ layers });

      document.querySelector<HTMLInputElement>("[role='switch']")?.click();
      button("Try again")?.click();
      button("Hour")?.click();
      button("Largest")?.click();

      expect(layers.setEnabled).toHaveBeenCalledExactlyOnceWith(
        "sample-points",
        false,
      );
      expect(layers.retry).toHaveBeenCalledExactlyOnceWith("sample-points");
      expect(layers.setControl).toHaveBeenCalledExactlyOnceWith(
        "sample-points",
        "window",
        "hour",
      );
      expect(layers.setSort).toHaveBeenCalledExactlyOnceWith(
        "sample-points",
        "largest",
      );
    });

    it("goes to the layers state it was handed last", async () => {
      const first = layersState([sorted({ enabled: false })]);
      const element = await mount({ layers: first });
      const next = layersState(first.layers);
      await update(element, { layers: next });

      document.querySelector<HTMLInputElement>("[role='switch']")?.click();

      expect(first.setEnabled).not.toHaveBeenCalled();
      expect(next.setEnabled).toHaveBeenCalledOnce();
    });

    it("shows the feature of the row pressed, in the list's order, and says so", async () => {
      const map = new FakeMapAdapter();
      const fit = vi.spyOn(map, "fitBounds");
      const announce = vi.fn();
      const onShowOnMap = vi.fn();
      const layers = layersState([
        sorted({ sorted: [FEATURES[1], FEATURES[0]] as never }),
      ]);
      await mount({ layers, map, announce, onShowOnMap });

      all("layer-list-row")[0]?.click();

      expect(layers.select).toHaveBeenCalledExactlyOnceWith(
        "sample-points",
        "b",
      );
      expect(map.getView().center.lat).toBeCloseTo(40);
      expect(fit.mock.calls[0]?.[1]?.padding).toEqual({
        top: 0,
        right: 0,
        bottom: 300,
        left: 0,
      });
      expect(announce).toHaveBeenCalledExactlyOnceWith(expect.anything(), {
        priority: "polite",
      });
      expect(say(announce.mock.calls[0]?.[0])).toBe("Showing Beta on the map.");
      expect(onShowOnMap).toHaveBeenCalledOnce();
    });

    it("selects a feature with no map, announcer or host to tell", async () => {
      const layers = layersState([sorted()]);
      await mount({ layers });

      all("layer-list-row")[0]?.click();

      expect(layers.select).toHaveBeenCalledOnce();
    });

    it("shows every row after Show all, and a page again once the layer has been off", async () => {
      const many = Array.from({ length: 55 }, (_, index) =>
        samplePoint(`p${index}`),
      );
      const on = sorted({ features: many, sorted: many });
      const element = await mount({ layers: layersState([on]) });
      expect(all("layer-list-row")).toHaveLength(50);

      button("Show all 55")?.click();
      await element.updateComplete;
      expect(all("layer-list-row")).toHaveLength(55);

      await update(element, {
        layers: layersState([{ ...on, enabled: false }]),
      });
      await update(element, { layers: layersState([on]) });
      expect(all("layer-list-row")).toHaveLength(50);
    });

    it("starts a layer's item afresh once the layer has left the page", async () => {
      const many = Array.from({ length: 55 }, (_, index) =>
        samplePoint(`p${index}`),
      );
      const on = sorted({ features: many, sorted: many });
      const element = await mount({ layers: layersState([on]) });
      button("Show all 55")?.click();
      await element.updateComplete;

      await update(element, {
        layers: layersState([layerOf(SAMPLE_TILE_LAYER)]),
      });
      await update(element, { layers: layersState([on]) });

      expect(all("layer-list-row")).toHaveLength(50);
    });
  });

  describe("choosing a day", () => {
    const timed = (time: string, more: Partial<DataLayers> = {}) =>
      layersState(
        [layerOf(SAMPLE_TIME_LAYER, { controls: { time, opacity: "0.8" } })],
        more,
      );
    const date = () => get("layer-control-sample-rain-time-date");

    it("asks for that day at the time of day shown, and says nothing when the day has it", async () => {
      const layers = timed("2026-11-09t0530");
      const announce = vi.fn();
      await mount({ layers, announce });

      input(date(), "2026-11-01");

      expect(layers.setControl).toHaveBeenCalledExactlyOnceWith(
        "sample-rain",
        "time",
        "2026-11-01t0530",
      );
      expect(announce).not.toHaveBeenCalled();
    });

    it("announces where the control moved the time", async () => {
      const announce = vi.fn();
      await mount({ layers: timed("2026-11-08t2130"), announce });

      input(date(), "2026-11-09");

      expect(say(announce.mock.calls[0]?.[0])).toBe(
        "Time moved to 06:00 UTC on 9 November 2026, the nearest available.",
      );
    });

    it("builds on the time and the clock it was handed last", async () => {
      let now = NOW;
      const element = await mount({
        layers: timed("2026-11-08t2130", { now: () => now }),
      });
      now = Date.UTC(2026, 10, 10, 12);
      const next = timed("2026-11-08t0030", { now: () => now });
      await update(element, { layers: next });

      input(date(), "2026-11-10");

      expect(next.setControl).toHaveBeenCalledExactlyOnceWith(
        "sample-rain",
        "time",
        "2026-11-10t0030",
      );
    });

    it("sets the time chosen as it is, and announces nothing", async () => {
      const layers = timed("2026-11-09t0600");
      const announce = vi.fn();
      await mount({ layers, announce });

      input(
        get("layer-control-sample-rain-time-time"),
        "2026-11-09t0530",
        "change",
      );

      expect(layers.setControl).toHaveBeenCalledExactlyOnceWith(
        "sample-rain",
        "time",
        "2026-11-09t0530",
      );
      expect(announce).not.toHaveBeenCalled();
    });
  });

  describe("saving a layer's features", () => {
    const savable = (features = FEATURES) =>
      layerOf(SAVABLE, { features, sorted: features });
    const press = (type = "geojson") =>
      get(`layer-save-${type}-sample-points`).click();
    const status = () => byTestId("layer-save-status-sample-points");

    it("hands the saver the file of the button pressed, dated by the day it is saved", async () => {
      let now = Date.UTC(2026, 10, 9, 23, 59);
      const saver = new FakeFileSaver();
      await mount({
        layers: layersState([savable()], { now: () => now }),
        saver,
      });

      now = Date.UTC(2026, 10, 10, 0, 1);
      press("csv");
      press("csv");

      await vi.waitFor(() => expect(saver.saved).toHaveLength(2));
      expect(saver.saved[0]?.filename).toBe("sample-points-2026-11-10.csv");
    });

    it.each([
      ["saved", undefined, "polite", "sample-points-2026-11-09.geojson"],
      ["failed", "failed", "assertive", "could not be saved"],
    ] as const)(
      "writes beside the buttons and announces that the file %s",
      async (_name, failure, priority, words) => {
        const saver = new FakeFileSaver();
        if (failure) {
          saver.failWith(failure);
        }
        const announce = vi.fn();
        await mount({ layers: layersState([savable()]), saver, announce });

        press();

        await vi.waitFor(() => expect(status()).toHaveTextContent(words));
        expect(announce).toHaveBeenCalledExactlyOnceWith(expect.anything(), {
          priority,
        });
        expect(say(announce.mock.calls[0]?.[0])).toContain(words);
      },
    );

    it.each([
      ["there is nothing to save", savable([])],
      ["the layer is off", { ...savable(), enabled: false }],
    ])("forgets the outcome once %s", async (_name, gone) => {
      const element = await mount({
        layers: layersState([savable()]),
        saver: new FakeFileSaver(),
      });
      press();
      await vi.waitFor(() => expect(status()).not.toBeNull());

      await update(element, { layers: layersState([gone]) });
      await update(element, { layers: layersState([savable()]) });

      expect(byTestId("layer-save-sample-points")).not.toBeNull();
      expect(status()).toBeNull();
    });

    it("saves nothing without a saver, or for a layer that does not allow it", async () => {
      const element = await mount({ layers: layersState([savable()]) });
      const announce = vi.fn();
      press();
      const saver = new FakeFileSaver();
      await update(element, {
        layers: layersState([layerOf(SAMPLE_FEED_LAYER)]),
        saver,
        announce,
      });

      itemElement("sample-points").save?.("csv");
      await new Promise((resolve) => setTimeout(resolve, 0));

      expect(saver.saved).toHaveLength(0);
      expect(announce).not.toHaveBeenCalled();
    });
  });

  describe("the feature card", () => {
    const open = (more: Partial<DataLayers> = {}) =>
      layersState([layerOf(SAMPLE_ALERT_LAYER)], { selected: alert, ...more });

    it("closes by hiding the affected area and then clearing the selection of its layer", async () => {
      const layers = open();
      await mount({ layers });

      get("feature-card-close").click();

      expect(layers.hideDetail).toHaveBeenCalledOnce();
      expect(layers.select).toHaveBeenCalledExactlyOnceWith(
        SAMPLE_ALERT_LAYER.id,
        null,
      );
      expect(layers.hideDetail.mock.invocationCallOrder[0]).toBeLessThan(
        layers.select.mock.invocationCallOrder[0] as number,
      );
    });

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

    it("goes back to the list, with focus, only when it was opened from one", async () => {
      const element = await mount({ layers: open() });
      expect(byTestId("feature-card-back")).toBeNull();
      const layers = open({ choices: [alert, gauge] });
      await update(element, { layers });

      get("feature-card-back").click();

      expect(layers.backToChoices).toHaveBeenCalledExactlyOnceWith({
        focus: true,
      });
      expect(byTestId("feature-choices")).toBeNull();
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
      const card = () => document.querySelector("article")?.parentElement;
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
      const list = document.querySelector("[data-testid='feature-choices']")
        ?.parentElement as FeatureChoicesElement;

      list.choose?.(9);

      expect(layers.select).not.toHaveBeenCalled();
    });

    it("closes by clearing the selection of the first feature's layer, and of none without a feature", async () => {
      const layers = found();
      const element = await mount({ layers });
      get("feature-choices-close").click();
      expect(layers.select).toHaveBeenCalledExactlyOnceWith(
        SAMPLE_ALERT_LAYER.id,
        null,
      );

      const empty = found([]);
      await update(element, { layers: empty });
      get("feature-choices-close").click();
      expect(empty.select).not.toHaveBeenCalled();
    });

    it("names each feature's layer from a key, and isolates each title", async () => {
      const named = (name: string): SelectedFeature => ({
        layer: layerOf({ ...SAMPLE_ALERT_LAYER, name }),
        feature: samplePoint("a", { title: "Brand", level: "Green" }),
      });
      await mount({
        messages: new FakeMessageCatalogue({
          overrides: { "layer.fire-alerts.name": "Brandwaarskuwings" },
        }),
        layers: found([named("layer.fire-alerts.name"), named("Plain layer")]),
      });

      const rows = all("feature-choices-row");
      expect(rows[0]).toHaveTextContent("Brandwaarskuwings");
      expect(rows[1]).toHaveTextContent("Plain layer");
      expect(rows[0]?.querySelector("bdi")).not.toBeNull();
      expect(rows[0]?.querySelector("bdi")).not.toHaveAttribute("dir");
    });
  });

  describe("turning layers off", () => {
    const both = (more: Partial<DataLayers> = {}) =>
      layersState(
        [layerOf(SAMPLE_FEED_LAYER), layerOf(SAMPLE_TILE_LAYER)],
        more,
      );

    it("turns off every layer that is on, as handed over last", async () => {
      const element = await mount({
        layers: layersState([layerOf(SAMPLE_FEED_LAYER)]),
      });
      const layers = both();
      await update(element, { layers });

      button(/^Turn off all/)?.click();

      expect(layers.turnOff).toHaveBeenCalledExactlyOnceWith([
        "sample-points",
        "sample-imagery",
      ]);
    });

    it("names a group's action by the heading its layers have now, in the same language", async () => {
      const element = await mount({ layers: both() });

      await update(element, {
        layers: layersState([
          layerOf({ ...SAMPLE_FEED_LAYER, group: "Renamed" }),
          layerOf(SAMPLE_TILE_LAYER),
        ]),
      });

      expect(button("Turn off 1 in Renamed")).toBeDefined();
    });

    it("turns off a group's layers and says which group asked", async () => {
      const layers = both();
      await mount({ layers });

      button("Turn off 1 in Imagery")?.click();

      expect(layers.turnOff).toHaveBeenCalledExactlyOnceWith(
        ["sample-imagery"],
        { group: "sample-imagery" },
      );
    });

    it.each([
      ["every layer", null],
      ["a group", "sample-points"],
    ])(
      "hands Undo and the countdown's holds of %s to the layers",
      async (_name, group) => {
        const layers = both({
          turnedOff: { count: 1, ids: ["sample-points"], group },
        });
        await mount({ layers });
        const undo = button(/^Undo/) as HTMLButtonElement;

        undo.click();
        undo.focus();
        vi.spyOn(undo, "matches").mockReturnValue(true);
        undo.dispatchEvent(new FocusEvent("focusin", { bubbles: true }));
        undo.blur();

        expect(layers.undoTurnOff).toHaveBeenCalledOnce();
        expect(layers.holdUndo).toHaveBeenCalledWith("focus");
        expect(layers.releaseUndo).toHaveBeenCalledWith("focus");
      },
    );
  });

  describe("the catalogue's status", () => {
    const failed = {
      status: "failed",
      skipped: 0,
      refresh: "idle",
      failed: true,
      awaited: true,
    } as const;

    it("asks the catalogue to load again, and takes focus to its heading once Try again has gone", async () => {
      const layers = layersState([], { catalogue: failed });
      const element = await mount({ layers });
      const retry = button("Try again") as HTMLButtonElement;
      retry.focus();
      retry.click();
      expect(layers.retryCatalogue).toHaveBeenCalledOnce();

      await update(element, {
        layers: layersState([layerOf(SAMPLE_FEED_LAYER)]),
      });

      expect(element.heading).toHaveFocus();
    });

    it("says the list is empty only when an awaited list holds no layers", async () => {
      const awaited = {
        status: "ready",
        skipped: 0,
        refresh: "idle",
        failed: false,
        awaited: true,
      } as const;
      const element = await mount({
        layers: layersState([], { catalogue: awaited }),
      });
      expect(get("catalogue-status")).toHaveTextContent(
        "No layers are available.",
      );

      await update(element, {
        layers: layersState([layerOf(SAMPLE_FEED_LAYER)], {
          catalogue: awaited,
        }),
      });
      expect(byTestId("catalogue-status")).toBeNull();
    });

    it("counts the definitions left out", async () => {
      await mount({
        layers: layersState([layerOf(SAMPLE_FEED_LAYER)], {
          catalogue: {
            status: "ready",
            skipped: 3,
            refresh: "idle",
            failed: false,
            awaited: false,
          },
        }),
      });
      expect(get("catalogue-skipped")).toHaveTextContent(
        "3 layers could not be shown",
      );
    });
  });

  describe("answering a tap", () => {
    const tapped = (more: Partial<DataLayers> = {}) =>
      layersState([layerOf(SAMPLE_ALERT_LAYER)], {
        selected: alert,
        focusPending: true,
        ...more,
      });
    const scrolls = () => {
      const spy = vi.fn();
      Element.prototype.scrollIntoView = spy;
      return spy;
    };
    afterEach(() => {
      Reflect.deleteProperty(Element.prototype, "scrollIntoView");
    });

    it("consumes it, then focuses the card's heading and scrolls to it, after the caller's own focus", async () => {
      const scroll = scrolls();
      const layers = tapped();
      const element = await mount({ layers });
      expect(layers.consumeFocus).not.toHaveBeenCalled();

      element.answerTap();
      element.heading?.focus();

      expect(layers.consumeFocus).toHaveBeenCalledOnce();
      await vi.waitFor(() => expect(get("feature-card-heading")).toHaveFocus());
      expect(scroll.mock.instances).toEqual([get("feature-card-heading")]);
      expect(scroll).toHaveBeenCalledWith({
        block: "start",
        behavior: "smooth",
      });
    });

    it("scrolls at once for a person who prefers reduced motion", async () => {
      const scroll = scrolls();
      const element = await mount({ layers: tapped(), reducedMotion: true });

      element.answerTap();

      await vi.waitFor(() =>
        expect(scroll).toHaveBeenCalledWith({
          block: "start",
          behavior: "auto",
        }),
      );
    });

    it("waits for a card it has not finished drawing", async () => {
      const element = await mount({
        layers: layersState([layerOf(SAMPLE_ALERT_LAYER)]),
      });
      element.layers = tapped();
      element.answerTap();

      await vi.waitFor(() => expect(get("feature-card-heading")).toHaveFocus());
    });

    it("focuses the list a tap found, and moves no map", async () => {
      const map = new FakeMapAdapter();
      const pan = vi.spyOn(map, "panBy");
      const element = await mount({
        layers: tapped({ selected: null, choices: [alert, gauge] }),
        map,
      });

      element.answerTap();

      await vi.waitFor(() =>
        expect(get("feature-choices-heading")).toHaveFocus(),
      );
      expect(pan).not.toHaveBeenCalled();
    });

    it("pans a point the sheet would hide", async () => {
      const map = new FakeMapAdapter();
      map.setView({ center: { lat: 20, lng: 10 }, zoom: 5 });
      const pan = vi.spyOn(map, "panBy");
      const element = await mount({ layers: tapped(), map });

      element.answerTap();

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
      const element = await mount({ layers, geometry, map });

      element.answerTap();
      await element.updateComplete;

      expect(layers.consumeFocus).not.toHaveBeenCalled();
      expect(get("feature-card-heading")).not.toHaveFocus();
      expect(pan).not.toHaveBeenCalled();
    });

    it("does nothing before it has been handed the layers", async () => {
      const element = await mount();
      expect(() => element.answerTap()).not.toThrow();
    });

    it("brings the card into view with the state that follows Show on map, and only that one", async () => {
      const scroll = scrolls();
      const before = layersState([
        layerOf(SAMPLE_ALERT_LAYER, {
          features: [alert.feature],
          sorted: [alert.feature],
          sortId: "newest",
        }),
      ]);
      const element = await mount({ layers: before, reducedMotion: true });

      all("layer-list-row")[0]?.click();
      // The section draws again for a reason of its own first, as it does
      // when a save answers: that is not the state that follows.
      element.requestUpdate();
      await element.updateComplete;
      expect(scroll).not.toHaveBeenCalled();

      await update(element, {
        layers: layersState(before.layers, { selected: alert }),
      });
      expect(scroll.mock.instances).toEqual([get("feature-card-heading")]);
      expect(scroll).toHaveBeenCalledWith({ block: "start", behavior: "auto" });

      await update(element, {
        layers: layersState(before.layers, { selected: alert }),
      });
      expect(scroll).toHaveBeenCalledOnce();
    });
  });

  it("is defined once, under a name of this copy's own", () => {
    expect(defineLayersSection()).toBe(defineLayersSection());
    expect(customElements.get(defineLayersSection())).toBe(
      LayersSectionElement,
    );
  });
});
