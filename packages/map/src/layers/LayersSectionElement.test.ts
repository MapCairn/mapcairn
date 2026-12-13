// SPDX-License-Identifier: Apache-2.0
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
  SAMPLE_TILE_LAYER,
  SAMPLE_TIME_LAYER,
  samplePoint,
} from "@mapcairn/core";
import { afterEach, describe, expect, it, vi } from "vitest";
import { elementHost } from "../panels/Section/Section.css";
import { CatalogueStatusElement } from "./CatalogueStatusElement";
import type { DataLayers } from "./dataLayers";
import { LayerItemElement } from "./LayerItemElement";
import * as styles from "./Layers.css";
import {
  defineLayersSection,
  LayersSectionElement,
} from "./LayersSectionElement";
import { alert, gauge, layerOf, layersStates, NOW } from "./layersTestUtils";
import type { DataLayerState } from "./layerTypes";
import type { RevealGeometry } from "./reveal";
import { TurnOffRowElement } from "./TurnOffRowElement";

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

const layersState = layersStates(() => vi.fn());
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
    it("says a disclaimer once for the layers of a group that share it", async () => {
      const second = {
        ...SAMPLE_ALERT_LAYER,
        id: "sample-alerts-two",
      } as LayerDefinition;
      await mount({
        layers: layersState([layerOf(SAMPLE_ALERT_LAYER), layerOf(second)]),
      });

      expect(document.querySelectorAll(`.${styles.disclaimer}`)).toHaveLength(
        1,
      );
      expect(
        get("layer-sample-alerts").querySelector(`.${styles.disclaimer}`),
      ).not.toBeNull();
    });

    it("hands the note to the next layer that is on when the first is turned off", async () => {
      const second = {
        ...SAMPLE_ALERT_LAYER,
        id: "sample-alerts-two",
      } as LayerDefinition;
      const element = await mount({
        layers: layersState([layerOf(SAMPLE_ALERT_LAYER), layerOf(second)]),
      });
      const note = (id: string) =>
        get(`layer-${id}`).querySelector(`.${styles.disclaimer}`);
      expect(note("sample-alerts")).not.toBeNull();
      expect(note("sample-alerts-two")).toBeNull();

      await update(element, {
        layers: layersState([
          layerOf(SAMPLE_ALERT_LAYER, { enabled: false }),
          layerOf(second),
        ]),
      });

      expect(note("sample-alerts")).toBeNull();
      expect(note("sample-alerts-two")).not.toBeNull();
    });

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
      expect(section).not.toHaveAttribute("aria-labelledby");
      expect(element.querySelector("h2, h3, h4, h5, h6")).toBeNull();
      expect(element.heading).toBeNull();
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
        layers: layersState([layerOf(SAMPLE_FEED_LAYER)]),
      });
      const hosts = [
        ...element.querySelectorAll(":scope > div > *, li > *, h3 ~ *"),
      ].filter((node) => node.localName.startsWith("mapcairn-"));
      expect(hosts.length).toBeGreaterThanOrEqual(4);
      for (const host of hosts) {
        expect(host.className).toBe(elementHost);
      }
    });

    it("starts with a layer group: the panel's title is the sheet's, so it draws no heading of its own", async () => {
      const element = await mount({
        layers: layersState([
          layerOf(SAMPLE_FEED_LAYER),
          layerOf(SAMPLE_TILE_LAYER),
        ]),
      });

      const headings = [...element.querySelectorAll("h2, h3, h4, h5, h6")];
      expect(headings[0]).toHaveTextContent("Samples");
      expect(headings.map((node) => node.textContent)).not.toContain("Layers");
      expect(get("sheet-section-layers")).not.toHaveAttribute(
        "aria-labelledby",
      );
    });

    it("lets the sheet arrive at the panel: the first group's heading carries the heading id and takes focus", async () => {
      const element = await mount({
        layers: layersState([layerOf(SAMPLE_FEED_LAYER)]),
      });

      const first = element.querySelector("h3") as HTMLElement;
      expect(first.id).toBe("layers-heading");
      expect(first.getAttribute("tabindex")).toBe("-1");
      expect(element.heading).toBe(first);
      expect(element.querySelectorAll("[id='layers-heading']")).toHaveLength(1);
    });

    it("heads its groups at its own level", async () => {
      const element = await mount({
        headingLevel: 4,
        layers: layersState([layerOf(SAMPLE_FEED_LAYER)]),
      });
      expect(element.heading?.localName).toBe("h4");
      expect(element.heading).toHaveTextContent("Samples");
    });

    it("leaves the card and the list a tap found to what replaces the panel's content", async () => {
      const element = await mount({
        layers: layersState([layerOf(SAMPLE_ALERT_LAYER)], { selected: alert }),
      });
      expect(byTestId("feature-card")).toBeNull();

      await update(element, {
        layers: layersState([layerOf(SAMPLE_ALERT_LAYER)], {
          choices: [alert, gauge],
        }),
      });
      expect(byTestId("feature-choices")).toBeNull();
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

    it("puts Turn off all layers first and the intro line after it, so the action is the first thing under the Map shape control", async () => {
      await mount({ layers: layersState([layerOf(SAMPLE_FEED_LAYER)]) });

      const turnOff = button(/^Turn off all/) as HTMLElement;
      const intro = get("sheet-section-layers").querySelector(
        "p",
      ) as HTMLElement;
      expect(intro).toHaveTextContent("Layers load from public providers");
      expect(
        turnOff.compareDocumentPosition(intro) &
          Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy();
    });

    it("keeps the ids of two sections on a page apart", async () => {
      const state = () =>
        layersState([
          layerOf(SAMPLE_TIME_LAYER, {
            controls: { time: "2026-11-09t0600", opacity: "0.8" },
          }),
        ]);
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
      layersState([layerOf(SAMPLE_FEED_LAYER), layerOf(SAMPLE_TILE_LAYER)]);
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

    it("are not drawn again when a new state changes nothing they read", async () => {
      const fixed = layersState([layerOf(SAMPLE_FEED_LAYER)]);
      const draws = spyOnDraws();
      const element = await mount({ layers: fixed });
      const drawn = draws.map((draw) => draw.mock.calls.length);

      await update(element, { layers: { ...fixed } });
      await update(element, { geometry: { ...PHONE } });

      expect(draws.map((draw) => draw.mock.calls.length)).toEqual(drawn);
    });

    it("draw the new words of the catalogue's status and a group's action", async () => {
      const layers = layersState([layerOf(SAMPLE_FEED_LAYER)], {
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
            "describe.layersSkipped": "{count} oorgeslaan|{count} oorgeslaan",
            "layers.turnOff.group":
              "{count} af in {group}|{count} af in {group}",
          },
        }),
      });

      expect(get("catalogue-skipped")).toHaveTextContent("1 oorgeslaan");
      expect(button("1 af in Samples")).toBeDefined();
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
          overrides: { "layers.turnOff.all": "Alles af" },
        }),
      });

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
        "Newest: 06:30 UTC",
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
    ])("hands Undo of %s to the layers", async (_name, group) => {
      const layers = both({
        turnedOff: { count: 1, ids: ["sample-points"], group },
      });
      await mount({ layers });
      const undo = button(/^Undo/) as HTMLButtonElement;

      undo.click();

      expect(layers.undoTurnOff).toHaveBeenCalledOnce();
    });
  });

  describe("the order on the map", () => {
    const TWO = () => [layerOf(SAMPLE_TILE_LAYER), layerOf(SAMPLE_FEED_LAYER)];

    it("lists the layers that are on after the groups, top first, once two are", async () => {
      await mount({ layers: layersState(TWO()) });

      const order = get("layer-order");
      expect(
        [...order.querySelectorAll("li")].map(
          (item) => item.querySelector("bdi")?.textContent,
        ),
      ).toEqual([SAMPLE_FEED_LAYER.name, SAMPLE_TILE_LAYER.name]);
      const heading = document.querySelector("h3#layers-heading") as Element;
      expect(
        heading.compareDocumentPosition(order) &
          Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy();
      expect(
        get("sheet-section-layers").lastElementChild?.contains(order),
      ).toBe(true);
    });

    it("keeps the section's heading on the first group, so focus still lands there", async () => {
      await mount({ layers: layersState(TWO()) });

      const headings = [
        ...get("sheet-section-layers").querySelectorAll("h3"),
      ].map((node) => node.textContent);
      expect(document.querySelector("#layers-heading")?.textContent).toBe(
        headings[0],
      );
      expect(headings.at(-1)).toBe("Order on the map");
    });

    it("has no list while fewer than two layers are on", async () => {
      const element = await mount({
        layers: layersState([layerOf(SAMPLE_TILE_LAYER)]),
      });
      expect(byTestId("layer-order")).toBeNull();

      await update(element, { layers: layersState([]) });
      expect(byTestId("layer-order")).toBeNull();
    });

    it("moves a layer when its button is pressed", async () => {
      const layers = layersState(TWO());
      await mount({ layers });

      button(`Move ${SAMPLE_TILE_LAYER.name} up`)?.click();
      button(`Move ${SAMPLE_FEED_LAYER.name} down`)?.click();

      expect(layers.moveLayer.mock.calls).toEqual([
        [SAMPLE_TILE_LAYER.id, "up"],
        [SAMPLE_FEED_LAYER.id, "down"],
      ]);
    });

    it("follows a change of the order, and goes when a layer goes off", async () => {
      const element = await mount({ layers: layersState(TWO()) });
      const swapped = [layerOf(SAMPLE_FEED_LAYER), layerOf(SAMPLE_TILE_LAYER)];

      await update(element, { layers: layersState(swapped) });
      expect(
        [...get("layer-order").querySelectorAll("bdi")].map(
          (node) => node.textContent,
        ),
      ).toEqual([SAMPLE_TILE_LAYER.name, SAMPLE_FEED_LAYER.name]);

      await update(element, {
        layers: layersState([
          layerOf(SAMPLE_FEED_LAYER),
          layerOf(SAMPLE_TILE_LAYER, { enabled: false }),
        ]),
      });
      expect(byTestId("layer-order")).toBeNull();
    });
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

  it("is defined once, under a name of this copy's own", () => {
    expect(defineLayersSection()).toBe(defineLayersSection());
    expect(customElements.get(defineLayersSection())).toBe(
      LayersSectionElement,
    );
  });
});
