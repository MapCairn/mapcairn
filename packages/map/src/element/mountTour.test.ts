// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
/** The first-visit tour a page gives a mounted map, as data. */
import {
  createFakeMapAdapterFactory,
  FakeDevicePreferences,
  FakeMessageCatalogue,
  MapEngineError,
  MemorySettingsStore,
  type Services,
} from "@mapcairn/core";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  button,
  container,
  destroyMounted,
  drawn,
  harness,
  mountOn,
} from "./elementTestHarness";
import { MountMapError } from "./MountMapError";
import type { MapCairnOptions, MountTour } from "./types";

afterEach(destroyMounted);

const tour: MountTour = {
  version: 2,
  welcome: {
    heading: "New here?",
    text: "A short tour of the depot map.",
    announcement: "A tour of the depot map is on offer.",
  },
  ending: { heading: "That is the tour", text: "Help can start it again." },
  steps: [
    {
      id: "layers",
      heading: "Turn on a layer",
      text: "Open Map options.",
      advance: { kind: "layer-on" },
      target: "map-options",
      side: "end",
    },
    {
      id: "search",
      heading: "Find a place",
      text: "Type a name.",
      advance: { kind: "surface", surface: "search" },
      target: "search",
    },
  ],
};

const CARD = '[data-testid="tour-card"]';

function find(element: HTMLElement, selector: string): Promise<HTMLElement> {
  return vi.waitFor(() => {
    const found = element.querySelector<HTMLElement>(selector);
    expect(found, selector).not.toBeNull();
    return found as HTMLElement;
  });
}

/** A map whose settings are kept, as a first visit with storage has them. */
async function mounted(
  options: MapCairnOptions,
  seen: number | null = null,
  persistent = true,
  more: Partial<Services> = {},
) {
  const element = container();
  const settings = new MemorySettingsStore({
    persistent,
    initial: { tourSeen: seen },
  });
  const tools = harness();
  const handle = mountOn(
    element,
    {
      ...tools,
      dependencies: {
        ...tools.dependencies,
        decorateServices: (built: Services) => ({
          ...built,
          settings,
          ...more,
        }),
      },
    },
    { tools: ["map-options", "settings", "search"], ...options },
  );
  await drawn(handle);
  return { element, settings };
}

async function pressIn(card: HTMLElement, name: string) {
  const found = [...card.querySelectorAll("button")].find(
    (candidate) => candidate.textContent === name,
  );
  expect(found, name).toBeDefined();
  found?.click();
}

describe("the welcome card", () => {
  it("is offered on a first visit that storage will remember, in the page's words", async () => {
    const { element } = await mounted({ tour });
    const card = await find(element, CARD);
    expect(card.querySelector("h2")?.textContent).toBe("New here?");
    expect(card.textContent).toContain("A short tour of the depot map.");
  });

  it("is said once, and takes no focus", async () => {
    const { element } = await mounted({ tour });
    const card = await find(element, CARD);
    await vi.waitFor(() =>
      expect(
        element.ownerDocument.body.textContent?.includes(
          "A tour of the depot map is on offer.",
        ),
      ).toBe(true),
    );
    expect(card.contains(element.ownerDocument.activeElement)).toBe(false);
  });

  it.each([
    ["the tour was answered", 2, true],
    ["storage will not remember the answer", null, false],
  ])("is not offered when %s", async (_why, seen, persistent) => {
    const { element } = await mounted({ tour }, seen, persistent);
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(element.querySelector(CARD)).toBeNull();
  });

  it("is offered again for a newer version of the tour", async () => {
    const { element } = await mounted({ tour: { ...tour, version: 3 } }, 2);
    await find(element, CARD);
  });

  it("holds the credits' first showing back while it is up, and not for a map with no tour", async () => {
    const withTour = await mounted({ tour });
    await find(withTour.element, CARD);
    await find(withTour.element, '[data-intro-held="true"]');
    const without = await mounted({});
    // The credits button is drawn once the map has started, and it is the
    // part that would carry the mark if a tour held it back.
    await button(without.element, "Map credits");
    expect(
      without.element.querySelector('[data-intro-held="true"]'),
    ).toBeNull();
  });

  it("sits in a slot that is inert while a modal sheet is open, and not when it closes", async () => {
    const { element } = await mounted({ tour });
    await find(element, CARD);
    const slot = element.querySelector<HTMLElement>('[data-chrome="tour"]');
    expect(slot).not.toBeNull();
    expect(slot).not.toHaveAttribute("inert");

    (await button(element, "Map options")).click();
    (await button(element, "Resize panel")).click();
    await vi.waitFor(() => expect(slot).toHaveAttribute("inert"));

    (await button(element, "Close")).click();
    await vi.waitFor(() => expect(slot).not.toHaveAttribute("inert"));
  });

  it("is not there for a map with no tour", async () => {
    const { element } = await mounted({});
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(element.querySelector(CARD)).toBeNull();
  });

  /** A map whose engine starts when the promise `settle` returns resolves, or fails when it rejects. */
  function withEngine(settle: () => Promise<void>) {
    const tools = harness((onCreate) => () => {
      const adapter = createFakeMapAdapterFactory(onCreate)();
      const start = adapter.mount.bind(adapter);
      adapter.mount = async (...args) => {
        await settle();
        return start(...args);
      };
      return adapter;
    });
    const element = container();
    const settings = new MemorySettingsStore({
      persistent: true,
      initial: { tourSeen: null },
    });
    void mountOn(
      element,
      {
        ...tools,
        dependencies: {
          ...tools.dependencies,
          decorateServices: (built: Services) => ({ ...built, settings }),
        },
      },
      { tour, tools: ["search"] },
    ).ready.catch(() => undefined);
    return element;
  }

  it("is held back while the map is loading, and comes once it has drawn", async () => {
    let start: () => void = () => undefined;
    const gate = new Promise<void>((resolve) => (start = resolve));
    const element = withEngine(() => gate);
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(element.querySelector(CARD)).toBeNull();

    start();

    await find(element, CARD);
  });

  it("is left out when the map cannot run", async () => {
    const element = withEngine(() =>
      Promise.reject(new MapEngineError("webgl-unavailable")),
    );
    await vi.waitFor(() =>
      expect(
        element.querySelector('[data-testid="webgl-unavailable"]'),
      ).not.toBeNull(),
    );
    expect(element.querySelector(CARD)).toBeNull();
  });
});

describe("taking the tour", () => {
  it("shows each step with its progress, then the ending, and remembers the answer", async () => {
    const { element, settings } = await mounted({ tour });
    const welcome = await find(element, CARD);
    await pressIn(welcome, "Take the tour");
    await vi.waitFor(() =>
      expect(element.querySelector(`${CARD} h2`)?.textContent).toBe(
        "Turn on a layer",
      ),
    );
    expect(element.querySelector(CARD)?.textContent).toContain("Step 1 of 2");
    expect(settings.get().tourSeen).toBe(2);
    await pressIn(element.querySelector(CARD) as HTMLElement, "Next");
    await vi.waitFor(() =>
      expect(element.querySelector(`${CARD} h2`)?.textContent).toBe(
        "Find a place",
      ),
    );
    await pressIn(element.querySelector(CARD) as HTMLElement, "Finish");
    await vi.waitFor(() =>
      expect(element.querySelector(`${CARD} h2`)?.textContent).toBe(
        "That is the tour",
      ),
    );
    await pressIn(element.querySelector(CARD) as HTMLElement, "Close");
    await vi.waitFor(() => expect(element.querySelector(CARD)).toBeNull());
  });

  it("takes focus to the card's heading when the tour starts and again on Next", async () => {
    const { element } = await mounted({ tour });
    await pressIn(await find(element, CARD), "Take the tour");
    await vi.waitFor(() =>
      expect(element.ownerDocument.activeElement?.textContent).toBe(
        "Turn on a layer",
      ),
    );
    await pressIn(element.querySelector(CARD) as HTMLElement, "Next");
    await vi.waitFor(() =>
      expect(element.ownerDocument.activeElement?.textContent).toBe(
        "Find a place",
      ),
    );
  });

  it("leaves Map options open when the tour is taken from the welcome card", async () => {
    const { element } = await mounted({ tour });
    (await button(element, "Map options")).click();
    await find(element, '[data-testid="sheet-section-basemap"]');
    await pressIn(await find(element, CARD), "Take the tour");
    await vi.waitFor(() =>
      expect(element.querySelector(`${CARD} h2`)?.textContent).toBe(
        "Turn on a layer",
      ),
    );
    expect(
      element.querySelector('[data-testid="sheet-section-basemap"]'),
    ).not.toBeNull();
  });

  it("puts the card against the side the step names, and the start side when it names none", async () => {
    const { element } = await mounted({ tour });
    await pressIn(await find(element, CARD), "Take the tour");
    await find(element, '[data-side="end"]');
    await pressIn(element.querySelector(CARD) as HTMLElement, "Next");
    await vi.waitFor(() =>
      expect(element.querySelector('[data-side="start"]')).not.toBeNull(),
    );
    expect(element.querySelector('[data-side="end"]')).toBeNull();
  });

  it("opens Map options on the section a step names", async () => {
    const { element } = await mounted({
      tour: {
        ...tour,
        steps: [{ ...tour.steps[0], opens: "pin" } as MountTour["steps"][0]],
      },
    });
    await pressIn(await find(element, CARD), "Take the tour");
    await vi.waitFor(() =>
      expect(element.querySelector(`${CARD} h2`)?.textContent).toBe(
        "Turn on a layer",
      ),
    );
    const scrolled = vi.fn();
    HTMLElement.prototype.scrollIntoView = scrolled;
    (await button(element, "Map options")).click();
    const heading = await find(element, '[data-testid="sheet-section-pin"] h3');
    await vi.waitFor(() => expect(scrolled.mock.contexts).toContain(heading));
  });

  it("goes on to the next step when the person does what the step asks", async () => {
    const { element } = await mounted({
      tour: {
        ...tour,
        steps: [
          {
            id: "open",
            heading: "Open Map options",
            text: "Press Map options.",
            advance: { kind: "surface", surface: "sheet" },
          },
          {
            id: "after",
            heading: "Well done",
            text: "That was it.",
            advance: { kind: "layer-on" },
          },
        ],
      },
    });
    await pressIn(await find(element, CARD), "Take the tour");
    await vi.waitFor(() =>
      expect(element.querySelector(`${CARD} h2`)?.textContent).toBe(
        "Open Map options",
      ),
    );
    (await button(element, "Map options")).click();
    await vi.waitFor(() =>
      expect(element.querySelector(`${CARD} h2`)?.textContent).toBe(
        "Well done",
      ),
    );
  });

  it("says the next step in the page's language when its words are keys, joining the progress and the heading", async () => {
    const { element } = await mounted(
      {
        tour: {
          ...tour,
          steps: [
            {
              ...tour.steps[0],
              advance: { kind: "surface", surface: "sheet" },
            } as MountTour["steps"][0],
            {
              id: "search",
              heading: "app.tour.search.heading",
              text: "app.tour.search.text",
              advance: { kind: "layer-on" },
            },
          ],
        },
      },
      null,
      true,
      {
        messages: new FakeMessageCatalogue({
          overrides: {
            "app.tour.search.heading": "Vind 'n plek",
            "app.tour.search.text": "Tik in Soek.",
          },
        }),
      },
    );
    await pressIn(await find(element, CARD), "Take the tour");
    (await button(element, "Map options")).click();

    await vi.waitFor(() =>
      expect(document.body.textContent).toContain(
        "Step 2 of 2, Vind 'n plek. Tik in Soek.",
      ),
    );
  });

  it("rings the control a step names while the step is current", async () => {
    const { element } = await mounted({ tour });
    await pressIn(await find(element, CARD), "Take the tour");
    await vi.waitFor(() =>
      expect(
        element
          .querySelector('button[aria-label="Map options"]')
          ?.getAttribute("data-tour-highlight"),
      ).toBe("true"),
    );
  });

  it("scrolls to that control in one jump when the device asks for less motion", async () => {
    const scrolled = vi.fn();
    HTMLElement.prototype.scrollIntoView = scrolled;
    const preferences = new FakeDevicePreferences();
    preferences.set({ reducedMotion: true });
    const { element } = await mounted({ tour }, null, true, { preferences });

    await pressIn(await find(element, CARD), "Take the tour");

    await vi.waitFor(() =>
      expect(scrolled).toHaveBeenCalledWith({
        block: "nearest",
        behavior: "auto",
      }),
    );
  });

  it("skips from the welcome card, remembers the answer and says so", async () => {
    const { element, settings } = await mounted({ tour });
    await pressIn(await find(element, CARD), "Skip");
    await vi.waitFor(() => expect(element.querySelector(CARD)).toBeNull());
    expect(settings.get().tourSeen).toBe(2);
    await vi.waitFor(() =>
      expect(element.ownerDocument.body.textContent).toContain(
        "Tour skipped. Help, in Settings, can start it again.",
      ),
    );
  });

  it("is skipped by Escape, which the card takes and the map does not take again", async () => {
    const { element } = await mounted({ tour });
    (await button(element, "Map options")).click();
    const card = await find(element, CARD);
    const heading = card.querySelector("h2") as HTMLElement;
    const pressed = new KeyboardEvent("keydown", {
      key: "Escape",
      bubbles: true,
      cancelable: true,
    });
    heading.dispatchEvent(pressed);
    expect(pressed.defaultPrevented).toBe(true);
    await vi.waitFor(() => expect(element.querySelector(CARD)).toBeNull());
    expect(
      element.querySelector('[data-testid="sheet-section-basemap"]'),
    ).not.toBeNull();
  });
});

describe("Help", () => {
  async function openHelp(options: MapCairnOptions) {
    const { element, settings } = await mounted(options, 2, false);
    (await button(element, "Settings")).click();
    await find(element, '[data-testid="sheet-section-help"]');
    return { element, settings };
  }

  it("offers the tour when the page has one, and starts it at the first step", async () => {
    const { element } = await openHelp({ tour });
    const help = element.querySelector(
      '[data-testid="sheet-section-help"]',
    ) as HTMLElement;
    const start = [...help.querySelectorAll("button")].find(
      (candidate) => candidate.textContent === "Take the tour",
    );
    expect(start).toBeDefined();
    start?.click();
    await vi.waitFor(() =>
      expect(element.querySelector(`${CARD} h2`)?.textContent).toBe(
        "Turn on a layer",
      ),
    );
    // The tour points at the map, so Help's own panel gives way to it.
    expect(
      element.querySelector('[data-testid="sheet-section-help"]'),
    ).toBeNull();
  });

  it("offers none when the page has no tour", async () => {
    const { element } = await openHelp({});
    expect(
      element.querySelector('[data-testid="sheet-section-help"]')?.textContent,
    ).not.toContain("Take the tour");
  });
});

describe("what it refuses", () => {
  const bad = (change: object) => ({ ...tour, ...change });
  it.each([
    ["a tour that is not an object", "tour", /tour must be an object/],
    ["a version that is not a whole number", bad({ version: 1.5 }), /version/],
    ["no steps", bad({ steps: [] }), /steps/],
    [
      "a step with no id",
      bad({ steps: [{ ...tour.steps[0], id: 3 }] }),
      /steps\[0\]\.id/,
    ],
    [
      "a step that advances on nothing known",
      bad({ steps: [{ ...tour.steps[0], advance: { kind: "magic" } }] }),
      /steps\[0\]\.advance/,
    ],
    [
      "a welcome card with no announcement",
      bad({ welcome: { heading: "h", text: "t" } }),
      /welcome\.announcement/,
    ],
    [
      "an ending with no text",
      bad({ ending: { heading: "h" } }),
      /ending\.text/,
    ],
    [
      "an empty welcome heading",
      bad({ welcome: { ...tour.welcome, heading: " " } }),
      /welcome\.heading cannot be empty/,
    ],
    [
      "an empty welcome text",
      bad({ welcome: { ...tour.welcome, text: "" } }),
      /welcome\.text cannot be empty/,
    ],
    [
      "an empty announcement",
      bad({ welcome: { ...tour.welcome, announcement: "" } }),
      /welcome\.announcement cannot be empty/,
    ],
    [
      "an empty ending heading",
      bad({ ending: { heading: "", text: "t" } }),
      /ending\.heading cannot be empty/,
    ],
    [
      "an empty step heading",
      bad({ steps: [{ ...tour.steps[0], heading: "" }] }),
      /steps\[0\]\.heading cannot be empty/,
    ],
    [
      "an empty step id",
      bad({ steps: [{ ...tour.steps[0], id: "" }] }),
      /steps\[0\]\.id cannot be empty/,
    ],
    [
      "a step that waits for a surface that is not one",
      bad({
        steps: [
          {
            ...tour.steps[0],
            advance: { kind: "surface", surface: "moon" },
          },
        ],
      }),
      /steps\[0\]\.advance\.surface/,
    ],
    [
      "a step that waits for a surface and names none",
      bad({
        steps: [{ ...tour.steps[0], advance: { kind: "surface" } }],
      }),
      /steps\[0\]\.advance\.surface/,
    ],
    [
      "a target that is not a control",
      bad({ steps: [{ ...tour.steps[0], target: "nowhere" }] }),
      /steps\[0\]\.target/,
    ],
    [
      "a side that is not a side",
      bad({ steps: [{ ...tour.steps[0], side: "middle" }] }),
      /steps\[0\]\.side/,
    ],
    [
      "a section Map options does not have",
      bad({ steps: [{ ...tour.steps[0], opens: "attic" }] }),
      /steps\[0\]\.opens/,
    ],
    [
      "two steps with one id",
      bad({ steps: [tour.steps[0], { ...tour.steps[1], id: "layers" }] }),
      /duplicate.*"layers"/,
    ],
  ])("%s", (_why, value, pattern) => {
    expect(() =>
      mountOn(container(), harness(), {
        tour: value as unknown as MountTour,
      }),
    ).toThrow(MountMapError);
    expect(() =>
      mountOn(container(), harness(), {
        tour: value as unknown as MountTour,
      }),
    ).toThrow(pattern);
  });
});
