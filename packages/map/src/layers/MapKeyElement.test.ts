// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import {
  defaultControlValues,
  FakeMessageCatalogue,
  type LayerDefinition,
  SAMPLE_ALERT_LAYER,
  SAMPLE_AREA_LAYER,
  SAMPLE_FEED_LAYER,
  SAMPLE_HEATMAP_LAYER,
  SAMPLE_TIME_LAYER,
} from "@mapcairn/core";
import { fireEvent, screen, within } from "@testing-library/dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import { stubResizeObserver } from "../chrome/MapChrome/chromeTestHarness";
import { mountElement, unmountElements } from "../elementTestUtils";
import { definePrivateElements } from "../lit/elements";
import type { DataLayerState } from "./dataLayers";
import { elementHost } from "./MapKey.css";
import type { MapKeyElement } from "./MapKeyElement";
import { type MapKeyContent, mapKeyContent } from "./mapKeyContent";

const tags = definePrivateElements();

const NOW = Date.UTC(2026, 10, 9, 12);
const TIMED_LAYER: LayerDefinition = {
  ...SAMPLE_TIME_LAYER,
  legend: [{ label: "Heavy rain", colour: "ordinal-5" }],
};

const DESKTOP = { width: 1280, height: 720 };
const PHONE = { width: 390, height: 844 };
const PHONE_ON_ITS_SIDE = { width: 844, height: 390 };
const UNMEASURED = { width: 0, height: 0 };

function contentOf(
  definitions: readonly LayerDefinition[],
  catalogue = new FakeMessageCatalogue(),
): MapKeyContent | null {
  const layers: DataLayerState[] = definitions.map((definition) => ({
    definition,
    enabled: true,
    controls: defaultControlValues(definition, NOW),
    status: { kind: "on" },
    features: [],
    sortId: "",
    sorted: [],
  }));
  return mapKeyContent(layers, catalogue);
}

const TWO = [SAMPLE_FEED_LAYER, SAMPLE_ALERT_LAYER];

type Settable = Partial<
  Pick<MapKeyElement, "content" | "viewport" | "defaultMinimised" | "idPrefix">
>;

async function mountKey(properties: Settable = {}): Promise<MapKeyElement> {
  const element = document.createElement(tags.mapKey) as MapKeyElement;
  element.content = contentOf(TWO);
  element.viewport = DESKTOP;
  element.idPrefix = "key-1";
  Object.assign(element, properties);
  return mountElement(element);
}

async function set(element: MapKeyElement, properties: Settable) {
  Object.assign(element, properties);
  await element.updateComplete;
}

async function press(element: MapKeyElement, button: HTMLElement) {
  fireEvent.click(button);
  await element.updateComplete;
}

afterEach(() => {
  unmountElements();
  vi.unstubAllGlobals();
});

const region = () => screen.queryByRole("region", { name: "Map key" });
const toggle = () => screen.getByRole("button", { name: /^Key, \d+ layers?$/ });
const expanded = () => toggle().getAttribute("aria-expanded");

describe("the private map key element", () => {
  it("is a Map key region in the light DOM, with a host that makes no box", async () => {
    const element = await mountKey();
    element.className = elementHost;

    expect(region()?.tagName).toBe("SECTION");
    expect(region()?.parentElement).toBe(element);
    expect(element.shadowRoot).toBeNull();
    expect(element.className).toBe(elementHost);
    expect(region()?.getAttribute("data-testid")).toBe("map-key");
  });

  it("draws nothing while it has no content, and the region when the content comes", async () => {
    const element = await mountKey({ content: null });
    expect(element.querySelector("*")).toBeNull();
    expect(element.textContent).toBe("");

    await set(element, { content: contentOf(TWO) });
    expect(region()).not.toBeNull();

    await set(element, { content: null });
    expect(region()).toBeNull();
  });

  it("has a heading and one block for each layer that is on, named in the catalogue's words", async () => {
    await mountKey({
      content: contentOf([SAMPLE_FEED_LAYER, SAMPLE_HEATMAP_LAYER]),
    });

    const key = screen.getByRole("region", { name: "Map key" });
    expect(
      within(key).getByRole("heading", { name: "Map key", level: 2 }),
    ).toBeInTheDocument();
    expect(
      within(key)
        .getAllByRole("heading", { level: 3 })
        .map((heading) => heading.textContent),
    ).toEqual([SAMPLE_FEED_LAYER.name, SAMPLE_HEATMAP_LAYER.name]);
    const list = within(key).getByRole("list", {
      name: `${SAMPLE_FEED_LAYER.name} key`,
    });
    expect(list.textContent).toBe("Below 33 to 55 and above");
    expect(
      within(list)
        .getAllByRole("listitem")
        .map((row) => row.textContent),
    ).toEqual(["Below 3", "3 to 5", "5 and above"]);
    expect(list.getAttribute("data-testid")).toBe(
      `map-key-list-${SAMPLE_FEED_LAYER.id}`,
    );
    expect(
      screen.getByTestId(`map-key-${SAMPLE_FEED_LAYER.id}`),
    ).toContainElement(list);
  });

  it("says in words which time a layer is set to, as text that is nothing else", async () => {
    await mountKey({ content: contentOf([TIMED_LAYER, SAMPLE_FEED_LAYER]) });

    const timed = screen.getByTestId(`map-key-${TIMED_LAYER.id}`);
    expect(timed.querySelector("p")?.textContent).toMatch(
      /^Showing \d\d:\d\d UTC on \d+ \w+ \d{4}$/,
    );
    expect(
      screen.getByTestId(`map-key-${SAMPLE_FEED_LAYER.id}`).querySelector("p"),
    ).toBeNull();
  });

  it("names the region by its heading, and the button's controls by the body, from the id prefix", async () => {
    await mountKey({ idPrefix: "k7" });

    expect(region()?.getAttribute("aria-labelledby")).toBe("k7-heading");
    expect(document.getElementById("k7-heading")?.textContent).toBe("Map key");
    expect(toggle().getAttribute("aria-controls")).toBe("k7-body");
    expect(screen.getByTestId("map-key-body").id).toBe("k7-body");
  });

  it("gives each hatched glyph a pattern of its own, as another key on the page does", async () => {
    const first = await mountKey({
      idPrefix: "a",
      content: contentOf([SAMPLE_AREA_LAYER]),
    });
    const second = await mountKey({
      idPrefix: "b",
      content: contentOf([SAMPLE_AREA_LAYER]),
    });

    const ids = [first, second].flatMap((key) =>
      [...key.querySelectorAll("pattern")].map((pattern) => pattern.id),
    );
    expect(ids.length).toBeGreaterThan(1);
    expect(new Set(ids).size).toBe(ids.length);
  });

  describe("minimising", () => {
    it("collapses to a chip with the count and a strip of glyphs, and restores in place, under one name", async () => {
      const element = await mountKey();
      const button = toggle();
      expect(button).toHaveAccessibleName("Key, 2 layers");
      expect(expanded()).toBe("true");
      button.focus();

      await press(element, button);

      expect(toggle()).toBe(button);
      expect(button).toHaveAccessibleName("Key, 2 layers");
      expect(button.getAttribute("aria-expanded")).toBe("false");
      expect(button.hasAttribute("aria-controls")).toBe(false);
      expect(button.textContent).toBe("Key, 2 layers");
      expect(button).toHaveFocus();
      expect(button.querySelectorAll("svg[aria-hidden='true']").length).toBe(3);
      expect(screen.queryByTestId("map-key-body")).toBeNull();
      expect(region()?.getAttribute("data-minimised")).toBe("true");
      expect(
        screen.getByRole("heading", { name: "Map key" }),
      ).toBeInTheDocument();

      await press(element, button);

      expect(
        screen.getByTestId(`map-key-${SAMPLE_FEED_LAYER.id}`),
      ).toBeInTheDocument();
      expect(toggle()).toBe(button);
      expect(expanded()).toBe("true");
      expect(button).toHaveFocus();
      expect(region()?.getAttribute("data-minimised")).toBe("false");
    });

    it("keeps its heading as the one name in both states, hidden from view when minimised", async () => {
      const element = await mountKey();
      const visible = screen.getByRole("heading", {
        name: "Map key",
      }).className;

      await press(element, toggle());

      expect(
        screen.getByRole("heading", { name: "Map key" }).className,
      ).not.toBe(visible);
    });

    it("shows the glyphs of the first three layers on the chip, and the count says the rest", async () => {
      await mountKey({
        defaultMinimised: true,
        content: contentOf([
          SAMPLE_FEED_LAYER,
          SAMPLE_ALERT_LAYER,
          SAMPLE_HEATMAP_LAYER,
          TIMED_LAYER,
        ]),
      });

      const chip = screen.getByRole("button", { name: "Key, 4 layers" });
      // Three glyphs and the chevron.
      expect(chip.querySelectorAll("svg[aria-hidden='true']").length).toBe(4);
    });

    it("names the button so that it starts with the words the chip shows", async () => {
      await mountKey({ defaultMinimised: true });

      const visible = toggle().textContent ?? "";
      expect(visible).not.toBe("");
      expect(toggle()).toHaveAccessibleName(new RegExp(`^${visible}`));
    });

    it("counts one layer in the singular", async () => {
      await mountKey({
        defaultMinimised: true,
        content: contentOf([SAMPLE_FEED_LAYER]),
      });

      expect(toggle()).toHaveAccessibleName("Key, 1 layer");
      expect(toggle().textContent).toBe("Key, 1 layer");
    });

    it("keeps its choice while layers come and go, even with none on", async () => {
      const element = await mountKey();
      await press(element, toggle());

      await set(element, { content: null });
      expect(region()).toBeNull();
      await set(element, { content: contentOf([SAMPLE_ALERT_LAYER]) });

      expect(expanded()).toBe("false");
    });
  });

  describe("where it starts: a phone in either orientation starts minimised", () => {
    it("is open on a desktop and minimised on a phone upright and on its side", async () => {
      await mountKey({ viewport: DESKTOP });
      expect(expanded()).toBe("true");
      unmountElements();

      await mountKey({ viewport: PHONE });
      expect(expanded()).toBe("false");
      unmountElements();

      await mountKey({ viewport: PHONE_ON_ITS_SIDE });
      expect(expanded()).toBe("false");
    });

    it("follows the host's choice over the screen", async () => {
      await mountKey({ viewport: PHONE, defaultMinimised: false });
      expect(expanded()).toBe("true");
      unmountElements();

      await mountKey({ viewport: DESKTOP, defaultMinimised: true });
      expect(expanded()).toBe("false");
    });

    it("is decided when the key first appears, so turning the phone does not flip it", async () => {
      const element = await mountKey({ viewport: PHONE });
      expect(expanded()).toBe("false");

      await set(element, { viewport: PHONE_ON_ITS_SIDE });
      expect(expanded()).toBe("false");
      await set(element, { viewport: DESKTOP });
      expect(expanded()).toBe("false");
    });

    it("stays open when a desktop window is made as small as a phone", async () => {
      const element = await mountKey({ viewport: DESKTOP });

      await set(element, { viewport: PHONE });

      expect(expanded()).toBe("true");
    });

    it("waits for the chrome's first measurement before deciding", async () => {
      const element = await mountKey({ viewport: UNMEASURED });
      // Until then it shows minimised, as the chrome does before it measures.
      expect(expanded()).toBe("false");

      await set(element, { viewport: DESKTOP });
      expect(expanded()).toBe("true");
      await set(element, { viewport: PHONE });
      expect(expanded()).toBe("true");
    });

    it("lets the person's choice win over what was decided, however the screen turns", async () => {
      const element = await mountKey({ viewport: DESKTOP });
      await press(element, toggle());

      await set(element, { viewport: PHONE });
      await set(element, { viewport: DESKTOP });

      expect(expanded()).toBe("false");
    });

    it("is decided once, not again when the key goes and comes back", async () => {
      const element = await mountKey({ viewport: PHONE });
      await set(element, { content: null });
      await set(element, { viewport: DESKTOP });

      await set(element, { content: contentOf(TWO) });

      expect(expanded()).toBe("false");
    });

    it("does not decide while it has nothing to show", async () => {
      const element = await mountKey({ viewport: PHONE, content: null });

      await set(element, { viewport: DESKTOP });
      await set(element, { content: contentOf(TWO) });

      expect(expanded()).toBe("true");
    });
  });

  describe("when it scrolls", () => {
    function shape(
      element: HTMLElement,
      scrollHeight: number,
      clientHeight: number,
    ) {
      Object.defineProperty(element, "scrollHeight", {
        value: scrollHeight,
        configurable: true,
      });
      Object.defineProperty(element, "clientHeight", {
        value: clientHeight,
        configurable: true,
      });
    }

    it("has a tab stop and a name only while its content is taller than it is", async () => {
      const observers = stubResizeObserver();
      await mountKey();
      const body = screen.getByTestId("map-key-body");
      expect(body).not.toHaveAttribute("tabindex");
      expect(body).not.toHaveAttribute("aria-label");

      shape(body, 500, 300);
      observers.trigger();
      expect(
        screen.getByRole("region", { name: "Layer keys" }),
      ).toHaveAttribute("tabindex", "0");

      shape(body, 300, 300);
      observers.trigger();
      expect(body).not.toHaveAttribute("tabindex");
      expect(body).not.toHaveAttribute("aria-label");
    });

    it("says which end has more behind it, so its edge fades, and stops saying it at the end", async () => {
      const observers = stubResizeObserver();
      await mountKey();
      const body = screen.getByTestId("map-key-body");
      shape(body, 500, 300);
      observers.trigger();
      expect(body.dataset.scrollMore).toBe("below");

      body.scrollTop = 200;
      body.dispatchEvent(new Event("scroll"));
      expect(body.dataset.scrollMore).toBe("above");

      shape(body, 300, 300);
      body.scrollTop = 0;
      observers.trigger();
      expect(body.dataset.scrollMore).toBe("none");
    });

    it("watches the blocks too, and stops while minimised and when it leaves the page", async () => {
      const observers = stubResizeObserver();
      const element = await mountKey();
      const body = screen.getByTestId("map-key-body");
      expect(observers.isObserved(body)).toBe(true);
      expect(observers.isObserved(body.firstElementChild as Element)).toBe(
        true,
      );

      await press(element, toggle());
      expect(observers.active).toBe(0);

      await press(element, toggle());
      expect(observers.active).toBe(1);
      expect(observers.isObserved(screen.getByTestId("map-key-body"))).toBe(
        true,
      );

      element.remove();
      expect(observers.active).toBe(0);
    });

    it("watches again, and names the box again, when it returns to the page or its words change", async () => {
      const observers = stubResizeObserver();
      const element = await mountKey();
      shape(screen.getByTestId("map-key-body"), 500, 300);
      observers.trigger();
      const parent = element.parentElement as HTMLElement;

      element.remove();
      parent.append(element);
      await element.updateComplete;
      expect(observers.active).toBe(1);

      const words = new FakeMessageCatalogue({
        language: "af",
        overrides: { "layers.key.scrolling": "Laaglegendes" },
      });
      await set(element, { content: contentOf(TWO, words) });
      const body = screen.getByTestId("map-key-body");
      shape(body, 500, 300);
      observers.trigger();

      expect(body.getAttribute("aria-label")).toBe("Laaglegendes");
      expect(observers.isObserved(body.firstElementChild as Element)).toBe(
        true,
      );
    });

    it("starts nothing when it left the page before it drew", async () => {
      const observers = stubResizeObserver();
      const element = document.createElement(tags.mapKey) as MapKeyElement;
      element.content = contentOf(TWO);
      element.viewport = DESKTOP;
      document.body.append(element);
      element.remove();

      await element.updateComplete;

      expect(observers.active).toBe(0);
    });

    it("does not look where the browser has no ResizeObserver", async () => {
      vi.stubGlobal("ResizeObserver", undefined);
      await mountKey();

      expect(screen.getByTestId("map-key-body")).not.toHaveAttribute(
        "tabindex",
      );
    });
  });
});
