// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import {
  BUILT_IN_BASEMAP_CATALOGUE,
  createFormatterRegistry,
  FakeClipboard,
  FakeFileSaver,
  FakeMessageCatalogue,
  FakeSearchProvider,
  MemorySettingsStore,
  SAMPLE_FEED_LAYER,
  type SheetSection,
} from "@mapcairn/core";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ENGLISH_MESSAGES } from "../../elementTestUtils";
import { layerOf, layersStates } from "../../layers/layersTestUtils";
import { elementHost } from "../Section/Section.css";
import { defineSheetContent, SheetContentElement } from "./SheetContentElement";
import type { SheetParts } from "./sheetParts";

const originalScroll = Element.prototype.scrollIntoView;
let scrollIntoView: ReturnType<typeof vi.fn>;

beforeEach(() => {
  scrollIntoView = vi.fn();
  Element.prototype.scrollIntoView = scrollIntoView as never;
});

afterEach(() => {
  Element.prototype.scrollIntoView = originalScroll;
  document.body.replaceChildren();
});

function basemapPart(): NonNullable<SheetParts["basemap"]> {
  return {
    catalogue: BUILT_IN_BASEMAP_CATALOGUE,
    value: "liberty",
    unavailable: new Set(),
    onChange: vi.fn(),
    clearUnavailable: vi.fn(),
    projection: "flat",
    setProjection: vi.fn(),
  };
}

function layersPart(): NonNullable<SheetParts["layers"]> {
  return {
    layers: layersStates(() => vi.fn())([layerOf(SAMPLE_FEED_LAYER)]),
    online: true,
    formatters: createFormatterRegistry(),
    geometry: {
      layout: "sheet",
      viewport: { width: 800, height: 600 },
      panelEdge: null,
    },
    showTurnOffAll: true,
    map: null,
    saver: new FakeFileSaver(),
  };
}

function pinPart(search = new FakeSearchProvider()) {
  return {
    pin: { position: { lat: 1, lng: 2 }, onClear: vi.fn() },
    dropPin: vi.fn(),
    showPin: vi.fn(),
    search,
    clipboard: new FakeClipboard(),
    canCopy: true,
    canLookUp: true,
  } satisfies SheetParts["pin"];
}

function helpPart(): NonNullable<SheetParts["help"]> {
  return { finePointer: false, hasSearch: true, shortcuts: {} };
}

function settingsPart(): NonNullable<SheetParts["settings"]> {
  return {
    theme: "system",
    setTheme: vi.fn(),
    settings: new MemorySettingsStore().get(),
    update: vi.fn(),
    persistent: true,
    finePointer: true,
    offered: [],
    direction: "ltr",
    privacyHref: "",
  };
}

function exportPart(): NonNullable<SheetParts["export"]> {
  return { map: null };
}

async function draw(
  parts: SheetParts,
  configure: (element: SheetContentElement) => void = () => {},
) {
  const element = document.createElement(
    defineSheetContent(),
  ) as SheetContentElement;
  element.idPrefix = "sheet-1";
  element.messages = ENGLISH_MESSAGES;
  element.announce = vi.fn();
  element.parts = parts;
  configure(element);
  document.body.append(element);
  await element.updateComplete;
  return element;
}

const headings = (element: Element) =>
  [...element.querySelectorAll("h3")].map((found) => found.textContent);

const heading = (element: Element, text: string) =>
  [...element.querySelectorAll("h3")].find(
    (candidate) => candidate.textContent === text,
  ) as HTMLElement;

describe("the sheet content element", () => {
  it("is defined once, under a numbered name", () => {
    expect(defineSheetContent()).toBe(defineSheetContent());
    expect(defineSheetContent()).toMatch(/^mapcairn-sheet-content-\d+$/);
  });

  it("draws nothing before it has the words", async () => {
    const element = document.createElement(
      defineSheetContent(),
    ) as SheetContentElement;
    document.body.append(element);
    await element.updateComplete;
    expect(element.children).toHaveLength(0);
  });

  it("draws each part it is handed, in its own order, as a child of the content", async () => {
    const element = await draw({
      export: exportPart(),
      pin: pinPart(),
      basemap: basemapPart(),
    });

    expect(headings(element)).toEqual(["Pin", "Save image"]);
    const content = element.querySelector('[data-testid="sheet-content"]');
    const basemap = element.querySelector(
      '[data-testid="sheet-section-basemap"]',
    );
    expect(basemap?.parentElement).toBe(content);
    const pinHost = element.querySelector(
      '[data-testid="sheet-section-pin"]',
    )?.parentElement;
    expect(pinHost?.parentElement).toBe(content);
    expect(pinHost?.className).toBe(elementHost);
    // The picker is drawn by the time the element says it is done.
    expect(basemap?.querySelector('input[type="radio"]')).not.toBeNull();
  });

  it("gives every heading an id under its prefix", async () => {
    const element = await draw({
      basemap: basemapPart(),
      pin: pinPart(),
      export: exportPart(),
    });

    expect([...element.querySelectorAll("h3")].map(({ id }) => id)).toEqual([
      "sheet-1-pin",
      "sheet-1-export",
    ]);
    expect(element.querySelector("summary")?.id).toBe("sheet-1-basemap");
  });

  it("puts Map style first as one short row, then the layers, the pin and Save image, and starts with a layer group", async () => {
    const element = await draw({
      export: exportPart(),
      pin: pinPart(),
      basemap: basemapPart(),
      layers: layersPart(),
    });

    const sections = [
      ...element.querySelectorAll("[data-testid^='sheet-section-']"),
    ]
      .map((section) => section.getAttribute("data-testid"))
      .filter((id) =>
        [
          "sheet-section-layers",
          "sheet-section-basemap",
          "sheet-section-pin",
          "sheet-section-export",
        ].includes(id ?? ""),
      );
    expect(sections).toEqual([
      "sheet-section-basemap",
      "sheet-section-layers",
      "sheet-section-pin",
      "sheet-section-export",
    ]);
    expect(element.querySelector("h3")).toHaveTextContent("Samples");
  });

  it("asks for the Map style section title by key", async () => {
    const messages = new FakeMessageCatalogue();
    await draw({ basemap: basemapPart() }, (element) => {
      element.messages = messages;
    });

    expect(messages.calls).toContainEqual({
      key: "panels.mapStyle.title",
      params: {},
    });
  });

  it("keeps each section's node when a part joins or leaves beside it", async () => {
    const parts = { basemap: basemapPart(), export: exportPart() };
    const element = await draw(parts);
    const before = heading(element, "Save image");

    element.parts = { ...parts, pin: pinPart() };
    await element.updateComplete;
    element.parts = parts;
    await element.updateComplete;

    expect(heading(element, "Save image")).toBe(before);
    expect(headings(element)).toEqual(["Save image"]);
  });

  it("says it has drawn only once the controls its sections compose have", async () => {
    const element = await draw({ help: helpPart() });
    const section = element.querySelector('[data-testid="sheet-section-help"]')
      ?.parentElement as Element;
    let finish: () => void = () => {};
    Object.defineProperty(section, "updateComplete", {
      value: new Promise<void>((resolve) => {
        finish = resolve;
      }),
    });
    let done = false;

    const asked = element.updateComplete.then(() => {
      done = true;
    });
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(done).toBe(false);
    finish();
    await asked;

    expect(done).toBe(true);
  });

  it("says a failed language load once, however often it draws", async () => {
    const announce = vi.fn();
    const settings: SheetParts["settings"] = {
      ...settingsPart(),
      offered: [
        { tag: "en-GB", label: "English" },
        { tag: "af", label: "Afrikaans" },
      ],
      languageLoad: { failed: "af", retrying: false, retry: vi.fn() },
    };
    const element = await draw({ settings }, (made) => {
      made.announce = announce;
    });

    element.parts = { settings: { ...settings } };
    await element.updateComplete;

    expect(announce).toHaveBeenCalledTimes(1);
  });
});

describe("the Map style row", () => {
  const summaryOf = (element: Element) =>
    element.querySelector("summary") as HTMLElement;
  const detailsOf = (element: Element) =>
    element.querySelector(
      '[data-testid="sheet-section-basemap"] details',
    ) as HTMLDetailsElement;

  /** Presses the summary and waits for the toggle event the browser fires after it. */
  async function press(element: SheetContentElement): Promise<void> {
    const toggled = new Promise((resolve) =>
      detailsOf(element).addEventListener("toggle", resolve, { once: true }),
    );
    summaryOf(element).click();
    await toggled;
    await element.updateComplete;
  }

  it("is one collapsed row that names the basemap and the shape in the summary", async () => {
    const element = await draw({ basemap: basemapPart() });

    expect(detailsOf(element).open).toBe(false);
    expect(summaryOf(element)).toHaveTextContent("Map style");
    expect(summaryOf(element)).toHaveTextContent("Liberty, Flat");
    expect(
      element.querySelector('[data-testid="sheet-section-basemap"]'),
    ).toHaveAccessibleName("Map style");
  });

  it("keeps the picker in the page while collapsed, so it keeps its state", async () => {
    const element = await draw({ basemap: basemapPart() });

    const picker = element.querySelector('[data-testid="basemap-picker"]');
    expect(picker).not.toBeNull();
    await press(element);
    expect(element.querySelector('[data-testid="basemap-picker"]')).toBe(
      picker,
    );
  });

  it("opens when pressed and stays as the person left it when the content draws again", async () => {
    const parts = { basemap: basemapPart() };
    const element = await draw(parts);

    await press(element);
    expect(detailsOf(element).open).toBe(true);

    element.parts = { basemap: { ...parts.basemap, value: "positron" } };
    await element.updateComplete;
    expect(detailsOf(element).open).toBe(true);

    await press(element);
    element.parts = { basemap: { ...parts.basemap, value: "liberty" } };
    await element.updateComplete;
    expect(detailsOf(element).open).toBe(false);
  });

  it("follows the basemap and the map shape in its summary", async () => {
    const parts = basemapPart();
    const element = await draw({ basemap: parts });

    element.parts = { basemap: { ...parts, projection: "globe" } };
    await element.updateComplete;
    expect(summaryOf(element)).toHaveTextContent("Liberty, Globe");

    element.parts = {
      basemap: { ...parts, projection: "globe", value: "positron" },
    };
    await element.updateComplete;
    expect(summaryOf(element)).toHaveTextContent("Positron, Globe");
  });

  it("asks for the summary by key, with the basemap and the shape as parameters", async () => {
    const messages = new FakeMessageCatalogue();
    await draw({ basemap: basemapPart() }, (element) => {
      element.messages = messages;
    });

    expect(messages.calls).toContainEqual({
      key: "panels.mapStyle.summary",
      params: { basemap: expect.any(String), shape: expect.any(String) },
    });
  });

  it("stays open while a basemap is marked unavailable, so its note and Try again are in view", async () => {
    const parts = basemapPart();
    const element = await draw({
      basemap: { ...parts, unavailable: new Set(["liberty"]) },
    });

    expect(detailsOf(element).open).toBe(true);
    expect(
      element.querySelector('[data-testid="basemap-try-again"]'),
    ).not.toBeNull();

    // Pressing the summary cannot close it: it is drawn open again.
    const closed = new Promise((resolve) =>
      detailsOf(element).addEventListener("toggle", resolve, { once: true }),
    );
    summaryOf(element).click();
    await closed;
    await element.updateComplete;
    expect(detailsOf(element).open).toBe(true);

    // Once the failure is cleared the row stays as it was, so the tile that
    // Try again moves focus to is not hidden.
    element.parts = { basemap: parts };
    await element.updateComplete;
    expect(detailsOf(element).open).toBe(true);
  });

  it("is where the sheet arrives when asked for the basemap section: open, focused and at the top", async () => {
    const element = await draw({ basemap: basemapPart(), pin: pinPart() });

    element.arrive("basemap");
    await element.updateComplete;
    await element.updateComplete;

    expect(detailsOf(element).open).toBe(true);
    expect(summaryOf(element)).toHaveFocus();
    expect(scrollIntoView).toHaveBeenCalledTimes(1);
  });
});

describe("arriving at a section", () => {
  const both = (): SheetParts => ({ pin: pinPart(), help: helpPart() });

  async function arrive(element: SheetContentElement, section?: SheetSection) {
    element.arrive(section);
    await element.updateComplete;
    await element.updateComplete;
  }

  it.each([
    ["left the page", (element: SheetContentElement) => element.remove()],
    [
      "given way to a card",
      (element: SheetContentElement) => {
        element.hidden = true;
      },
    ],
  ])("moves to no section once the content has %s", async (_why, go) => {
    const element = await draw(both());

    element.arrive("help");
    go(element);
    await element.updateComplete;
    await element.updateComplete;

    expect(scrollIntoView).not.toHaveBeenCalled();
  });

  it("goes only to the last section asked for before it could move", async () => {
    const element = await draw(both());

    element.arrive("help");
    element.arrive("pin");
    element.arrive();
    await element.updateComplete;
    await element.updateComplete;

    expect(heading(element, "Pin")).toHaveFocus();
    expect(scrollIntoView).toHaveBeenCalledTimes(1);
    expect(scrollIntoView.mock.contexts[0]).toBe(heading(element, "Pin"));
  });

  it("does nothing without a section", async () => {
    const element = await draw(both());
    await arrive(element);

    expect(scrollIntoView).not.toHaveBeenCalled();
    expect(document.body).toHaveFocus();
  });

  it("focuses the section's heading and scrolls it to the top", async () => {
    const element = await draw(both());
    await arrive(element, "help");

    expect(heading(element, "Help")).toHaveFocus();
    expect(scrollIntoView).toHaveBeenCalledTimes(1);
    expect(scrollIntoView.mock.contexts[0]).toBe(heading(element, "Help"));
    expect(scrollIntoView).toHaveBeenCalledWith({
      block: "start",
      behavior: "smooth",
    });
  });

  it("scrolls without animation under reduced motion", async () => {
    const element = await draw(both(), (made) => {
      made.reducedMotion = true;
    });
    await arrive(element, "help");

    expect(scrollIntoView).toHaveBeenCalledWith({
      block: "start",
      behavior: "auto",
    });
  });

  it("moves only when it is given a section", async () => {
    const element = await draw(both());
    await arrive(element, "help");
    (document.activeElement as HTMLElement).blur();
    await arrive(element);
    expect(document.body).toHaveFocus();

    await arrive(element, "pin");
    expect(heading(element, "Pin")).toHaveFocus();
    expect(scrollIntoView).toHaveBeenCalledTimes(2);
  });

  it("leaves focus where the parent moved it after asking, and still scrolls", async () => {
    const title = document.createElement("button");
    document.body.append(title);
    const element = await draw(both());

    element.arrive("help");
    title.focus();
    await element.updateComplete;
    await element.updateComplete;

    expect(title).toHaveFocus();
    expect(scrollIntoView.mock.contexts[0]).toBe(heading(element, "Help"));
  });

  it("scrolls the whole content to its top for the layers, not their first group heading, so what stands above that heading stays in view", async () => {
    const element = await draw({
      basemap: basemapPart(),
      layers: layersPart(),
    });
    await arrive(element, "layers");

    expect(scrollIntoView).toHaveBeenCalledTimes(1);
    expect(scrollIntoView.mock.contexts[0]).toBe(
      element.querySelector('[data-testid="sheet-content"]'),
    );
  });

  it("does nothing for a section it does not draw", async () => {
    const element = await draw(both());
    await arrive(element, "layers");

    expect(scrollIntoView).not.toHaveBeenCalled();
    expect(document.body).toHaveFocus();
    expect(element).toBeInstanceOf(SheetContentElement);
  });
});
