// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
/** The first-visit tour a page gives a mounted map, as data. */
import { MemorySettingsStore, type Services } from "@mapcairn/core";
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
        decorateServices: (built: Services) => ({ ...built, settings }),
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
    await find(without.element, '[data-testid="map-credits"], [data-map-host]');
    expect(
      without.element.querySelector('[data-intro-held="true"]'),
    ).toBeNull();
  });

  it("is not there for a map with no tour", async () => {
    const { element } = await mounted({});
    await new Promise((resolve) => setTimeout(resolve, 20));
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

  it("skips from the welcome card, remembers the answer and says so", async () => {
    const { element, settings } = await mounted({ tour });
    await pressIn(await find(element, CARD), "Skip");
    await vi.waitFor(() => expect(element.querySelector(CARD)).toBeNull());
    expect(settings.get().tourSeen).toBe(2);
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
