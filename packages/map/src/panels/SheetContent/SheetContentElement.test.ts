// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import {
  BUILT_IN_BASEMAP_CATALOGUE,
  createFakeServices,
  createFormatterRegistry,
  FakeClipboard,
  FakeMessageCatalogue,
  FakeSearchProvider,
  MemorySettingsStore,
  type SheetSection,
} from "@mapcairn/core";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ENGLISH_MESSAGES } from "../../services/englishMessages";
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
  };
}

function pinPart(search = new FakeSearchProvider()) {
  return {
    pin: { position: { lat: 1, lng: 2 }, onClear: vi.fn() },
    dropPin: vi.fn(),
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

    expect(headings(element)).toEqual(["Basemap", "Pin", "Save image"]);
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
      "sheet-1-basemap",
      "sheet-1-pin",
      "sheet-1-export",
    ]);
  });

  it("asks for the Basemap section title by key", async () => {
    const messages = new FakeMessageCatalogue();
    await draw({ basemap: basemapPart() }, (element) => {
      element.messages = messages;
    });

    expect(messages.calls).toContainEqual({
      key: "panels.basemap.title",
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
    expect(headings(element)).toEqual(["Basemap", "Save image"]);
  });

  it("drops a lookup in flight when the Pin part leaves, and when the element leaves the page", async () => {
    const search = new FakeSearchProvider();
    const signals: (AbortSignal | undefined)[] = [];
    vi.spyOn(search, "reverse").mockImplementation((_point, options) => {
      signals.push(options?.signal);
      return new Promise(() => {});
    });
    const element = await draw({ pin: pinPart(search) });
    const lookUp = () =>
      element
        .querySelector<HTMLButtonElement>('[data-testid="pin-lookup"]')
        ?.click();

    lookUp();
    element.parts = {};
    await element.updateComplete;
    element.parts = { pin: pinPart(search) };
    await element.updateComplete;
    lookUp();
    element.remove();

    expect(signals.map((signal) => signal?.aborted)).toEqual([true, true]);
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

  it("puts the card back to not looked up when the search provider changes, and drops the lookup in flight", async () => {
    const search = new FakeSearchProvider();
    let signal: AbortSignal | undefined;
    vi.spyOn(search, "reverse").mockImplementation((_point, options) => {
      signal = options?.signal;
      return new Promise(() => {});
    });
    const part = pinPart(search);
    const element = await draw({ pin: part });
    element
      .querySelector<HTMLButtonElement>('[data-testid="pin-lookup"]')
      ?.click();

    element.parts = { pin: { ...part, search: new FakeSearchProvider() } };
    await element.updateComplete;

    expect(signal?.aborted).toBe(true);
    expect(
      element.querySelector('[data-testid="pin-address-loading"]'),
    ).toBeNull();
  });

  it("follows the host's lookup note when it changes", async () => {
    const part = pinPart();
    const noted = (lookupNote: string): SheetParts => ({
      pin: { ...part, pin: { ...part.pin, lookupNote } },
    });
    const element = await draw(noted("First note."));

    element.parts = noted("Second note.");
    await element.updateComplete;

    expect(
      element.querySelector('[data-testid="pin-lookup-note"]')?.textContent,
    ).toBe("Second note.");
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

  it("draws again when a part's own state changes", async () => {
    const search = new FakeSearchProvider();
    vi.spyOn(search, "reverse").mockImplementation(() => new Promise(() => {}));
    const element = await draw({ pin: pinPart(search) });

    element
      .querySelector<HTMLButtonElement>('[data-testid="pin-lookup"]')
      ?.click();

    await vi.waitFor(() =>
      expect(
        element.querySelector('[data-testid="pin-address-loading"]'),
      ).not.toBeNull(),
    );
  });
});

describe("arriving at a section", () => {
  const both = (): SheetParts => ({ pin: pinPart(), help: helpPart() });

  async function arrive(element: SheetContentElement, section?: SheetSection) {
    element.arrive(section);
    await element.updateComplete;
    await element.updateComplete;
  }

  /** A layers state with a tap on the map waiting; it draws no section. */
  function tapped() {
    const consumeFocus = vi.fn();
    const layers = {
      focusPending: true,
      selected: null,
      choices: [{}],
      consumeFocus,
      layers: [],
      catalogue: {
        status: "ready",
        awaited: false,
        skipped: 0,
        refresh: "idle",
      },
    } as unknown as NonNullable<SheetParts["layers"]>["layers"];
    const part: SheetParts["layers"] = {
      layers,
      online: true,
      formatters: createFormatterRegistry(),
      geometry: {
        layout: "sheet",
        viewport: { width: 400, height: 800 },
        panelEdge: null,
      },
      showTurnOffAll: true,
      map: null,
      reducedMotion: false,
      saver: createFakeServices().fileSaver,
    };
    return { part, consumeFocus };
  }

  it("answers a tap once the content has drawn", async () => {
    const { part, consumeFocus } = tapped();
    const element = await draw({ layers: part });

    await arrive(element);

    expect(consumeFocus).toHaveBeenCalled();
  });

  it("leaves a tap unanswered when the content has left the page, so its card is not lost", async () => {
    const { part, consumeFocus } = tapped();
    const element = await draw({ layers: part });

    element.arrive("help");
    element.remove();
    await element.updateComplete;
    await element.updateComplete;

    expect(consumeFocus).not.toHaveBeenCalled();
    expect(scrollIntoView).not.toHaveBeenCalled();
  });

  it("asks nothing of the pin's card once the content has left the page", async () => {
    const element = await draw(both());
    const card = element.querySelector('[data-testid="sheet-section-pin"]')
      ?.parentElement as unknown as { focusCard: () => void };
    const focus = vi.spyOn(card, "focusCard");

    element.focusCard();
    element.remove();
    await element.updateComplete;
    await element.updateComplete;

    expect(focus).not.toHaveBeenCalled();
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

  it("does nothing for a section it does not draw", async () => {
    const element = await draw(both());
    await arrive(element, "layers");

    expect(scrollIntoView).not.toHaveBeenCalled();
    expect(document.body).toHaveFocus();
  });

  it("focuses the pin's card after the section it arrived at", async () => {
    const element = await draw(both());

    element.arrive("pin");
    element.focusCard();

    await vi.waitFor(() =>
      expect(
        element.querySelector('[data-testid="pin-card-heading"]'),
      ).toHaveFocus(),
    );
  });

  it("focuses a card asked for before it has drawn", async () => {
    const element = document.createElement(
      defineSheetContent(),
    ) as SheetContentElement;
    element.messages = ENGLISH_MESSAGES;
    element.parts = { pin: pinPart() };
    document.body.append(element);

    element.focusCard();

    await vi.waitFor(() =>
      expect(
        element.querySelector('[data-testid="pin-card-heading"]'),
      ).toHaveFocus(),
    );
  });

  it("does nothing when asked for a card and it has no Pin part", async () => {
    const element = await draw({ help: helpPart() });
    element.focusCard();
    await element.updateComplete;

    expect(document.body).toHaveFocus();
    expect(element).toBeInstanceOf(SheetContentElement);
  });
});
