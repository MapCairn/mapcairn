// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
/**
 * Finding out what is at a place, and the selected set, as a mounted map wires
 * them: what a tap, the I key and Escape reach, what opens and is said, and
 * what is drawn. The cases are the reference host's
 * (`packages/web/src/App.identify.test.tsx`, `App.selection.test.tsx`).
 */
import {
  FakeLayerSource,
  type FakeMapAdapter,
  FakeRoutingProvider,
  type IdentifiableLayerDefinition,
  isIdentifiable,
  type LatLng,
  type LayerDefinition,
  MemoryFeatureSelection,
  MemoryUrlState,
  SAMPLE_FEED_LAYER,
  SAMPLE_IDENTIFY_LAYER,
  type Services,
  samplePoint,
} from "@mapcairn/core";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { IDENTIFY_FEEDBACK_MS } from "../layers";
import {
  button,
  container,
  destroyMounted,
  drawn,
  harness,
  mount,
  remember,
} from "./elementTestHarness";
import type { MapCairnOptions, MapHandle } from "./types";

/** Whether a bar button is on: a button that opens a panel says it with `aria-expanded`, one that turns a tool on with `aria-pressed`. */
function on(opener: HTMLElement): string | null {
  return (
    opener.getAttribute("aria-pressed") ?? opener.getAttribute("aria-expanded")
  );
}

afterEach(() => {
  vi.useRealTimers();
  destroyMounted();
});

// The announcer spaces what it says by timers, so some cases wait for real.
vi.setConfig({ testTimeout: 20_000 });

const FLOOD = SAMPLE_IDENTIFY_LAYER.id;
const POINTS = SAMPLE_FEED_LAYER.id;
const RAIN: IdentifiableLayerDefinition = {
  ...SAMPLE_IDENTIFY_LAYER,
  id: "sample-rain",
  name: "Sample rain",
};
const PLACE: LatLng = { lat: -33.9, lng: 18.4 };
const LINE = "Looking up what is here";
/** The documented delay before the line shows, written out so a change to the constant fails. */
const FEEDBACK_DELAY_MS = 400;
const SHEET = '[data-chrome="sheet"]';
/** Long enough for the announcer to send what it holds, and for a late answer to settle. */
const SPOKEN = { timeout: 15_000 };

interface Mounted {
  readonly element: HTMLElement;
  readonly handle: MapHandle;
  readonly source: FakeLayerSource;
  readonly adapter: () => FakeMapAdapter;
}

const DEFAULT_TOOLS: NonNullable<MapCairnOptions["tools"]> = [
  "layers",
  "directions",
  "draw",
  "settings",
];

/** A map with these layers on, a layer source to script, and the page's own services. */
async function identifyMap(
  definitions: readonly LayerDefinition[],
  script: (source: FakeLayerSource) => void = () => {},
  services: Partial<Services> = {},
  options: MapCairnOptions = {},
): Promise<Mounted> {
  const source = new FakeLayerSource();
  script(source);
  const tools = harness();
  const element = container();
  const handle = remember(
    mount(
      element,
      {
        tools: DEFAULT_TOOLS,
        layers: definitions,
        services: {
          layerSource: source,
          routing: new FakeRoutingProvider(),
        },
        ...options,
      },
      {
        ...tools.dependencies,
        decorateServices: (built: Services) => ({
          ...built,
          url: new MemoryUrlState({
            layers: {
              enabled: definitions.map(({ id }) => id),
              controls: {},
            },
          }),
          ...services,
        }),
      },
    ),
  );
  await drawn(handle);
  // A tap or a key before the interface and the layers have drawn finds nothing to ask.
  await button(element, "Settings");
  const adapter = () => tools.adapters[0] as FakeMapAdapter;
  // The interface answers a tap or a key only once it holds the engine, which
  // Zoom in shows by reaching it.
  const zoomIn = vi.spyOn(adapter(), "zoomIn");
  await vi.waitFor(async () => {
    (await button(element, "Zoom in")).click();
    expect(zoomIn).toHaveBeenCalled();
  });
  await vi.waitFor(() => {
    const ids = adapter()
      .drawnLayers()
      .map((layer) => layer.id);
    // Without Map options the interface lists no layer, so none is drawn.
    const listed = (options.tools ?? DEFAULT_TOOLS).includes("layers");
    for (const { id } of listed ? definitions.filter(isIdentifiable) : []) {
      expect(ids).toContain(id);
    }
  });
  return {
    element,
    handle,
    source,
    adapter,
  };
}

function find(element: HTMLElement, selector: string): Promise<HTMLElement> {
  return vi.waitFor(() => {
    const found = element.querySelector<HTMLElement>(selector);
    expect(found, selector).not.toBeNull();
    return found as HTMLElement;
  });
}

const testId = (element: HTMLElement, id: string) =>
  find(element, `[data-testid="${id}"]`);
const region = (element: HTMLElement) => find(element, "[data-map-host]");
const sheetState = (element: HTMLElement) =>
  element.querySelector(SHEET)?.getAttribute("data-state");

function sheetSays(element: HTMLElement, text: string): Promise<void> {
  return vi.waitFor(() =>
    expect(element.querySelector(SHEET)?.textContent).toContain(text),
  );
}

const spoken = (element: HTMLElement) =>
  [...element.querySelectorAll('[data-testid^="live-region-"]')]
    .map((node) => node.textContent)
    .join(" ");

/**
 * Records every text the live regions hold from now on, so a message another
 * announcement replaces soon after is still seen. Call `stop` when done.
 */
function recordSpeech(element: HTMLElement) {
  const texts: string[] = [];
  const observer = new MutationObserver(() => texts.push(spoken(element)));
  observer.observe(element, {
    subtree: true,
    childList: true,
    characterData: true,
  });
  return {
    heard: (text: string) =>
      vi.waitFor(
        () => expect(texts.some((said) => said.includes(text))).toBe(true),
        SPOKEN,
      ),
    stop: () => observer.disconnect(),
  };
}

function hears(element: HTMLElement, text: string): Promise<void> {
  return vi.waitFor(() => expect(spoken(element)).toContain(text), SPOKEN);
}

/** A key pressed on a node, as one that can be handled once: cancelable. */
function press(target: Element, key: string): KeyboardEvent {
  const event = new KeyboardEvent("keydown", {
    key,
    bubbles: true,
    cancelable: true,
  });
  target.dispatchEvent(event);
  return event;
}

/**
 * Lets what a settled lookup does after it run: a fixed number of turns of the
 * event loop, not a span of time, so a slow machine waits no less.
 */
async function later(): Promise<void> {
  for (let turn = 0; turn < SETTLE_TURNS; turn += 1) {
    await new Promise<void>((resolve) => setTimeout(resolve, 0));
  }
}
const SETTLE_TURNS = 20;

/** Waits until the open feature card's title has focus, which a lookup or a tap moves there. */
function focusOnCard(element: HTMLElement): Promise<void> {
  return vi.waitFor(() => {
    expect(
      element.querySelector('[data-testid="feature-card"]'),
    ).not.toBeNull();
    expect(document.activeElement).toBe(element.querySelector(`${SHEET} h2`));
  });
}

/** The lookups the layer source was asked for, and whether each was aborted. */
const asked = (mounted: Mounted) => mounted.source.identifyRequests;

describe("a tap on the plain map", () => {
  it("opens the card of what a raster layer finds, asking at the tapped place and zoom", async () => {
    const mounted = await identifyMap(
      [SAMPLE_FEED_LAYER, SAMPLE_IDENTIFY_LAYER],
      (source) =>
        source.setIdentified(FLOOD, [samplePoint("a", { title: "Gauge 4" })]),
    );
    mounted.adapter().simulateClick(PLACE);
    await sheetSays(mounted.element, "Gauge 4");
    expect(sheetState(mounted.element)).toBe("open");
    await focusOnCard(mounted.element);
    const [request] = asked(mounted);
    expect(request?.at.latlng).toEqual(PLACE);
    expect(request?.at.zoom).toBe(mounted.adapter().getView().zoom);
  });

  it("opens a list when several layers find something, and says so once", async () => {
    const mounted = await identifyMap(
      [SAMPLE_IDENTIFY_LAYER, RAIN],
      (source) => {
        source.setIdentified(FLOOD, [samplePoint("a")]);
        source.setIdentified("sample-rain", [samplePoint("b")]);
      },
    );
    mounted.adapter().simulateClick(PLACE);
    await vi.waitFor(() =>
      expect(
        mounted.element.querySelector(`${SHEET} h2`)?.textContent,
      ).toContain("2 features here"),
    );
    await hears(mounted.element, "2 features here. Choose one from the list.");
  });

  it("says nothing was found and leaves the sheet closed", async () => {
    const mounted = await identifyMap([SAMPLE_IDENTIFY_LAYER]);
    mounted.adapter().simulateClick(PLACE);
    await hears(mounted.element, "Nothing found here.");
    expect(sheetState(mounted.element)).toBe("closed");
  });

  it("asks nothing when the tap lands on a drawn feature, which opens its own card", async () => {
    const mounted = await identifyMap(
      [SAMPLE_FEED_LAYER, SAMPLE_IDENTIFY_LAYER],
      (source) => {
        source.setFeatures(POINTS, [samplePoint("a", { title: "Alpha" })]);
        source.setIdentified(FLOOD, [samplePoint("flood")]);
      },
    );
    await vi.waitFor(() =>
      expect(mounted.adapter().featuresOf(POINTS)).toHaveLength(1),
    );
    mounted.adapter().simulateFeatureTap(POINTS, "a");
    await sheetSays(mounted.element, "Alpha");
    expect(sheetState(mounted.element)).toBe("open");
    expect(asked(mounted)).toEqual([]);
  });

  it("brings the sheet to where the card and the map share the screen on Show on map", async () => {
    const mounted = await identifyMap([SAMPLE_FEED_LAYER], (source) =>
      source.setFeatures(POINTS, [samplePoint("a", { title: "Alpha" })]),
    );
    await vi.waitFor(() =>
      expect(mounted.adapter().featuresOf(POINTS)).toHaveLength(1),
    );
    mounted.adapter().simulateFeatureTap(POINTS, "a");
    await sheetSays(mounted.element, "Alpha");
    const detent = () =>
      mounted.element.querySelector(SHEET)?.getAttribute("data-detent");
    // Resizing cycles the sheet through its detents, so one of them is not "half".
    const resize = await button(mounted.element, "Resize panel");
    for (let tries = 0; tries < 3 && detent() === "half"; tries += 1) {
      resize.click();
      await later();
    }
    expect(detent()).not.toBe("half");
    const reveal = await vi.waitFor(() => {
      const found = [...mounted.element.querySelectorAll("button")].find(
        (candidate) => candidate.textContent === "Show on map",
      );
      expect(found).toBeDefined();
      return found as HTMLElement;
    });
    const adapter = mounted.adapter();
    const moves = [
      vi.spyOn(adapter, "setView"),
      vi.spyOn(adapter, "panBy"),
      vi.spyOn(adapter, "fitBounds"),
    ];
    reveal.click();
    await vi.waitFor(() => expect(detent()).toBe("half"));
    expect(moves.some((move) => move.mock.calls.length > 0)).toBe(true);
  });

  it("opens the card of a tapped feature and tells the page, whatever the sheet was doing", async () => {
    const mounted = await identifyMap([SAMPLE_FEED_LAYER], (source) =>
      source.setFeatures(POINTS, [samplePoint("a", { title: "Alpha" })]),
    );
    const taps = vi.fn();
    mounted.handle.on("featuretap", taps);
    await vi.waitFor(() =>
      expect(mounted.adapter().featuresOf(POINTS)).toHaveLength(1),
    );
    mounted.adapter().simulateFeatureTap(POINTS, "a");
    await sheetSays(mounted.element, "Alpha");
    expect(taps).toHaveBeenCalledTimes(1);
    await focusOnCard(mounted.element);
  });

  it.each([
    ["directions", "Directions"],
    ["drawing", "Draw"],
  ])("asks nothing while %s takes the taps", async (_name, opener) => {
    const mounted = await identifyMap([SAMPLE_IDENTIFY_LAYER]);
    (await button(mounted.element, opener)).click();
    await vi.waitFor(async () =>
      expect(on(await button(mounted.element, opener))).toBe("true"),
    );
    mounted.adapter().simulateClick(PLACE);
    await later();
    expect(asked(mounted)).toEqual([]);
  });

  it("asks nothing when no layer answers a tap", async () => {
    const mounted = await identifyMap([SAMPLE_FEED_LAYER]);
    mounted.adapter().simulateClick(PLACE);
    await later();
    expect(asked(mounted)).toEqual([]);
    expect(spoken(mounted.element)).not.toContain("Nothing found");
  });
});

describe("the I key", () => {
  it("asks at the centre of the map, wrapped to -180 up to 180, and opens the card", async () => {
    const mounted = await identifyMap([SAMPLE_IDENTIFY_LAYER], (source) =>
      source.setIdentified(FLOOD, [samplePoint("a", { title: "Gauge 4" })]),
    );
    mounted.adapter().setView({ center: { lat: 10, lng: 190 }, zoom: 6 });
    press(await region(mounted.element), "i");
    await sheetSays(mounted.element, "Gauge 4");
    await focusOnCard(mounted.element);
    const [request] = asked(mounted);
    expect(request?.at.latlng.lat).toBeCloseTo(10);
    expect(request?.at.latlng.lng).toBeCloseTo(-170);
  });

  it("asks at the antimeridian as -180, not 180", async () => {
    const mounted = await identifyMap([SAMPLE_IDENTIFY_LAYER]);
    mounted.adapter().setView({ center: { lat: 10, lng: 180 }, zoom: 6 });
    press(await region(mounted.element), "i");
    await vi.waitFor(() => expect(asked(mounted)).toHaveLength(1));
    expect(asked(mounted)[0]?.at.latlng.lng).toBeCloseTo(-180);
  });

  it("opens the card of a feature drawn at the centre", async () => {
    const mounted = await identifyMap(
      [SAMPLE_FEED_LAYER, SAMPLE_IDENTIFY_LAYER],
      (source) =>
        source.setFeatures(POINTS, [samplePoint("a", { title: "Alpha" })]),
    );
    await vi.waitFor(() =>
      expect(mounted.adapter().featuresOf(POINTS)).toHaveLength(1),
    );
    mounted
      .adapter()
      .simulateFeatureHits([{ layerId: POINTS, featureId: "a" }]);
    await sheetSays(mounted.element, "Alpha");
    // Close it, then ask again with the feature still under the centre.
    (await button(mounted.element, "Close")).click();
    await vi.waitFor(() => expect(sheetState(mounted.element)).toBe("closed"));
    press(await region(mounted.element), "i");
    await sheetSays(mounted.element, "Alpha");
    expect(sheetState(mounted.element)).toBe("open");
    await focusOnCard(mounted.element);
  });

  it("says nothing is at the centre when no layer answers a tap", async () => {
    const mounted = await identifyMap([SAMPLE_FEED_LAYER], (source) =>
      source.setFeatures(POINTS, [samplePoint("a")]),
    );
    // Drawn layers are held by the interface, which then answers the key.
    await vi.waitFor(() =>
      expect(mounted.adapter().featuresOf(POINTS)).toHaveLength(1),
    );
    press(await region(mounted.element), "i");
    await hears(mounted.element, "No features at the centre of the map.");
  });

  it("says what the layers found, not that nothing is at the centre", async () => {
    const mounted = await identifyMap([SAMPLE_IDENTIFY_LAYER]);
    press(await region(mounted.element), "i");
    await hears(mounted.element, "Nothing found here.");
    expect(spoken(mounted.element)).not.toContain("No features at the centre");
  });

  it.each([
    ["directions", "Directions"],
    ["drawing", "Draw"],
  ])(
    "asks no raster layer while %s, and says nothing is at the centre",
    async (_name, opener) => {
      const mounted = await identifyMap([SAMPLE_IDENTIFY_LAYER]);
      (await button(mounted.element, opener)).click();
      await vi.waitFor(async () =>
        expect(on(await button(mounted.element, opener))).toBe("true"),
      );
      press(await region(mounted.element), "i");
      await hears(mounted.element, "No features at the centre of the map.");
      expect(asked(mounted)).toEqual([]);
    },
  );

  it("is listed in the keyboard instructions only when there are layers to ask", async () => {
    const withLayers = await identifyMap([SAMPLE_IDENTIFY_LAYER]);
    const without = await identifyMap([], () => {}, {}, { layers: undefined });
    const line = "Show what is at the centre";
    await vi.waitFor(() =>
      expect(withLayers.element.textContent).toContain(line),
    );
    expect(without.element.textContent).not.toContain(line);
  });
});

describe("layers without the Map options tool", () => {
  const options: MapCairnOptions = { tools: ["draw", "settings"] };
  const line = "Show what is at the centre";

  /**
   * How long the first message a map says takes at most. The control below
   * hears one within it, so the quiet it is held to here means something. The
   * announcer's own timers cannot be stepped from outside the page's clock.
   */
  const FIRST_MESSAGE_MS = 1500;

  async function tapAndKey(mounted: Mounted): Promise<void> {
    const host = await region(mounted.element);
    mounted.adapter().simulateClick(PLACE);
    press(host, "i");
  }

  it("is the same map with Map options and a tool open, which says there is nothing at the centre within that time", async () => {
    const mounted = await identifyMap([SAMPLE_IDENTIFY_LAYER]);
    (await button(mounted.element, "Draw")).click();
    await tapAndKey(mounted);
    await vi.waitFor(
      () =>
        expect(spoken(mounted.element)).toContain(
          "No features at the centre of the map.",
        ),
      { timeout: FIRST_MESSAGE_MS },
    );
  });

  it("asks nothing, says nothing and opens no sheet on a tap or the I key", async () => {
    const mounted = await identifyMap(
      [SAMPLE_IDENTIFY_LAYER],
      (source) => source.setIdentified(FLOOD, [samplePoint("a")]),
      {},
      options,
    );
    await tapAndKey(mounted);
    await new Promise<void>((resolve) => setTimeout(resolve, FIRST_MESSAGE_MS));
    expect(asked(mounted)).toEqual([]);
    expect(spoken(mounted.element)).not.toContain("Nothing found");
    expect(spoken(mounted.element)).not.toContain("No features");
    expect(sheetState(mounted.element)).toBe("closed");
  });

  it("lists no I line in the keyboard instructions", async () => {
    const mounted = await identifyMap(
      [SAMPLE_IDENTIFY_LAYER],
      () => {},
      {},
      options,
    );
    await region(mounted.element);
    expect(mounted.element.textContent).not.toContain(line);
  });
});

describe("ending a lookup", () => {
  async function waiting(options: Partial<MapCairnOptions> = {}) {
    const mounted = await identifyMap(
      [SAMPLE_IDENTIFY_LAYER],
      (source) =>
        source.setIdentified(FLOOD, [samplePoint("a", { title: "Gauge 4" })]),
      {},
      options,
    );
    const release = mounted.source.holdIdentify(FLOOD);
    mounted.adapter().simulateClick(PLACE);
    await vi.waitFor(() => expect(asked(mounted)).toHaveLength(1));
    const request = asked(mounted)[0];
    return {
      ...mounted,
      release,
      aborted: () => request?.signal?.aborted,
    };
  }

  it("is what Escape does first, leaving the sheet open until the next press", async () => {
    const mounted = await waiting();
    (await button(mounted.element, "Layers")).click();
    await vi.waitFor(() => expect(sheetState(mounted.element)).toBe("open"));
    // Opening a surface ended that lookup, so start another one over the sheet.
    mounted.source.holdIdentify(FLOOD);
    mounted.adapter().simulateClick(PLACE);
    await vi.waitFor(() => expect(asked(mounted)).toHaveLength(2));
    const second = asked(mounted)[1];
    expect(second?.signal?.aborted).toBe(false);
    const ending = press(await region(mounted.element), "Escape");
    expect(second?.signal?.aborted).toBe(true);
    expect(ending.defaultPrevented).toBe(true);
    expect(sheetState(mounted.element)).toBe("open");
    const closing = press(await region(mounted.element), "Escape");
    expect(closing.defaultPrevented).toBe(true);
    await vi.waitFor(() => expect(sheetState(mounted.element)).toBe("closed"));
  });

  it("is what Escape does from elsewhere in the map's element, and once only", async () => {
    const mounted = await waiting();
    (await button(mounted.element, "Layers")).click();
    await vi.waitFor(() => expect(sheetState(mounted.element)).toBe("open"));
    mounted.source.holdIdentify(FLOOD);
    mounted.adapter().simulateClick(PLACE);
    await vi.waitFor(() => expect(asked(mounted)).toHaveLength(2));
    const second = asked(mounted)[1];
    press(await button(mounted.element, "Layers"), "Escape");
    expect(second?.signal?.aborted).toBe(true);
    expect(sheetState(mounted.element)).toBe("open");
  });

  it("drops a late answer, which opens and says nothing", async () => {
    const mounted = await waiting();
    press(await region(mounted.element), "Escape");
    expect(mounted.aborted()).toBe(true);
    mounted.release();
    await later();
    expect(sheetState(mounted.element)).toBe("closed");
    expect(spoken(mounted.element)).not.toContain("Gauge 4");
  });

  it("is what a long press does, which drops the pin instead", async () => {
    const mounted = await waiting();
    const host = await region(mounted.element);
    host.dispatchEvent(
      new MouseEvent("contextmenu", {
        bubbles: true,
        cancelable: true,
        clientX: 10,
        clientY: 10,
      }),
    );
    expect(mounted.aborted()).toBe(true);
    mounted.release();
    await later();
    expect(
      mounted.element.querySelector('[data-testid="feature-card"]'),
    ).toBeNull();
    await testId(mounted.element, "pin-marker");
  });

  it.each([
    ["Settings", "Settings"],
    ["drawing", "Draw"],
    ["Layers", "Layers"],
  ])("is what opening %s does", async (_name, opener) => {
    const mounted = await waiting();
    (await button(mounted.element, opener)).click();
    await vi.waitFor(() => expect(mounted.aborted()).toBe(true));
    mounted.release();
    await later();
    expect(
      mounted.element.querySelector('[data-testid="feature-card"]'),
    ).toBeNull();
  });

  it("is what a tap on a drawn feature does, whose card its late answer must not replace", async () => {
    const mounted = await identifyMap(
      [SAMPLE_FEED_LAYER, SAMPLE_IDENTIFY_LAYER],
      (source) => {
        source.setFeatures(POINTS, [samplePoint("a", { title: "Alpha" })]);
        source.setIdentified(FLOOD, [samplePoint("late", { title: "Late" })]);
      },
    );
    await vi.waitFor(() =>
      expect(mounted.adapter().featuresOf(POINTS)).toHaveLength(1),
    );
    const release = mounted.source.holdIdentify(FLOOD);
    mounted.adapter().simulateClick(PLACE);
    await vi.waitFor(() => expect(asked(mounted)).toHaveLength(1));
    mounted.adapter().simulateFeatureTap(POINTS, "a");
    await sheetSays(mounted.element, "Alpha");
    release();
    await later();
    expect(mounted.element.querySelector(SHEET)?.textContent).toContain(
      "Alpha",
    );
    expect(mounted.element.querySelector(SHEET)?.textContent).not.toContain(
      "Late",
    );
  });
});

describe("the waiting line", () => {
  const status = (element: HTMLElement) =>
    element.querySelector<HTMLElement>('[data-testid="identify-status"]');

  async function holding(key = false) {
    const mounted = await identifyMap([SAMPLE_IDENTIFY_LAYER], (source) =>
      source.setIdentified(FLOOD, [samplePoint("a", { title: "Gauge 4" })]),
    );
    const release = mounted.source.holdIdentify(FLOOD);
    if (key) {
      press(await region(mounted.element), "i");
    } else {
      mounted.adapter().simulateClick(PLACE);
    }
    await vi.waitFor(() => expect(asked(mounted)).toHaveLength(1));
    return { ...mounted, release };
  }

  it("shows exactly when the delay has passed, and not a moment before", async () => {
    const mounted = await identifyMap([SAMPLE_IDENTIFY_LAYER]);
    mounted.source.holdIdentify(FLOOD);
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    mounted.adapter().simulateClick(PLACE);
    await vi.advanceTimersByTimeAsync(0);
    expect(asked(mounted)).toHaveLength(1);
    // Lets React draw the lookup, which starts the delay; no time passes here.
    const drawNow = async () => {
      await vi.advanceTimersByTimeAsync(0);
      await new Promise<void>((resolve) => setImmediate(resolve));
      await vi.advanceTimersByTimeAsync(0);
    };
    await drawNow();
    await vi.advanceTimersByTimeAsync(FEEDBACK_DELAY_MS - 1);
    await drawNow();
    expect(status(mounted.element)).toBeNull();
    await vi.advanceTimersByTimeAsync(1);
    await drawNow();
    expect(status(mounted.element)).not.toBeNull();
    // The line fills its text two animation frames after it is drawn.
    await vi.waitFor(() =>
      expect(status(mounted.element)?.textContent).toContain(LINE),
    );
  });

  it("shows for the I key too", async () => {
    const mounted = await holding(true);
    await vi.waitFor(
      () => expect(status(mounted.element)?.textContent).toContain(LINE),
      { timeout: IDENTIFY_FEEDBACK_MS * 10 },
    );
  });

  it("goes with the result, which opens the card", async () => {
    const mounted = await holding();
    await vi.waitFor(() => expect(status(mounted.element)).not.toBeNull(), {
      timeout: IDENTIFY_FEEDBACK_MS * 10,
    });
    mounted.release();
    await sheetSays(mounted.element, "Gauge 4");
    expect(status(mounted.element)).toBeNull();
  });

  it("ends the lookup and the line from its own dismiss button", async () => {
    const mounted = await holding();
    await vi.waitFor(() => expect(status(mounted.element)).not.toBeNull(), {
      timeout: IDENTIFY_FEEDBACK_MS * 10,
    });
    const dismiss = status(mounted.element)?.querySelector(
      "button[aria-label='Dismiss']",
    );
    expect(dismiss).not.toBeNull();
    (dismiss as HTMLElement).focus();
    (dismiss as HTMLElement).click();
    await vi.waitFor(() => expect(status(mounted.element)).toBeNull());
    // Focus was in the line, so it goes to this map's own region.
    await vi.waitFor(() =>
      expect(document.activeElement).toBe(
        mounted.element.querySelector("[data-map-host]"),
      ),
    );
    expect(asked(mounted)[0]?.signal?.aborted).toBe(true);
    mounted.release();
    await later();
    expect(sheetState(mounted.element)).toBe("closed");
  });

  it("goes when Escape ends the lookup", async () => {
    const mounted = await holding();
    await vi.waitFor(() => expect(status(mounted.element)).not.toBeNull(), {
      timeout: IDENTIFY_FEEDBACK_MS * 10,
    });
    press(await region(mounted.element), "Escape");
    await vi.waitFor(() => expect(status(mounted.element)).toBeNull());
  });
});

describe("the selected set", () => {
  const REFERENCE = { layerId: POINTS, featureId: "a" };
  const feature = (source: FakeLayerSource) =>
    source.setFeatures(POINTS, [samplePoint("a", { title: "Alpha" })]);

  beforeEach(() => {
    // happy-dom has no layout, so the fake map would see nothing.
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue(
      new DOMRect(0, 0, 800, 600),
    );
  });

  // `destroyMounted` restores every mock too; this says so where the spy is made.
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("marks the selected features on the map when the page gives a store", async () => {
    const selection = new MemoryFeatureSelection();
    selection.replace([REFERENCE]);
    const mounted = await identifyMap([SAMPLE_FEED_LAYER], feature, {
      selection,
    });
    mounted.adapter().setView({ center: PLACE, zoom: 6 });
    await testId(mounted.element, "selection-highlights");
    await vi.waitFor(() =>
      expect(
        mounted.element.querySelectorAll('[data-testid="selection-highlight"]'),
      ).toHaveLength(1),
    );
  });

  it("follows the store when the page changes it", async () => {
    const selection = new MemoryFeatureSelection();
    const mounted = await identifyMap([SAMPLE_FEED_LAYER], feature, {
      selection,
    });
    mounted.adapter().setView({ center: PLACE, zoom: 6 });
    await testId(mounted.element, "selection-highlights");
    expect(
      mounted.element.querySelectorAll('[data-testid="selection-highlight"]'),
    ).toHaveLength(0);
    selection.replace([REFERENCE]);
    await vi.waitFor(() =>
      expect(
        mounted.element.querySelectorAll('[data-testid="selection-highlight"]'),
      ).toHaveLength(1),
    );
  });

  it("offers no selection, and draws none, when the page gives no store", async () => {
    const mounted = await identifyMap([SAMPLE_FEED_LAYER], feature);
    await vi.waitFor(() =>
      expect(mounted.adapter().featuresOf(POINTS)).toHaveLength(1),
    );
    expect(
      mounted.element.querySelector('[data-testid="selection-highlights"]'),
    ).toBeNull();
  });

  it("rings the point whose card is open", async () => {
    const mounted = await identifyMap([SAMPLE_FEED_LAYER], feature);
    await vi.waitFor(() =>
      expect(mounted.adapter().featuresOf(POINTS)).toHaveLength(1),
    );
    mounted.adapter().simulateFeatureTap(POINTS, "a");
    await testId(mounted.element, "selection-marker");
  });

  describe("the Select toggle on the card", () => {
    /** Opens the card of the feature `a` and returns its Select toggle. */
    async function openToggle(mounted: Mounted): Promise<HTMLElement> {
      await vi.waitFor(() =>
        expect(mounted.adapter().featuresOf(POINTS)).toHaveLength(1),
      );
      mounted.adapter().simulateFeatureTap(POINTS, "a");
      return testId(mounted.element, "feature-card-select");
    }

    it("is a button named Select that says it is not pressed until the feature is selected", async () => {
      const mounted = await identifyMap([SAMPLE_FEED_LAYER], feature, {
        selection: new MemoryFeatureSelection(),
      });
      const toggle = await openToggle(mounted);
      expect(toggle.tagName).toBe("BUTTON");
      expect(toggle.textContent).toContain("Select");
      expect(toggle.getAttribute("aria-pressed")).toBe("false");
      expect(toggle.hasAttribute("tabindex")).toBe(false);
    });

    it("selects the feature and says so once, then deselects it and says that", async () => {
      const selection = new MemoryFeatureSelection();
      const mounted = await identifyMap([SAMPLE_FEED_LAYER], feature, {
        selection,
      });
      const toggle = await openToggle(mounted);

      const speech = recordSpeech(mounted.element);
      toggle.click();
      expect(selection.getState()).toEqual([REFERENCE]);
      await vi.waitFor(() =>
        expect(toggle.getAttribute("aria-pressed")).toBe("true"),
      );
      await speech.heard("Added Alpha. 1 selected.");

      toggle.click();
      expect(selection.getState()).toEqual([]);
      await vi.waitFor(() =>
        expect(toggle.getAttribute("aria-pressed")).toBe("false"),
      );
      await speech.heard("Removed Alpha. 0 selected.");
      speech.stop();
    });

    it("keeps focus on the toggle after a press", async () => {
      const mounted = await identifyMap([SAMPLE_FEED_LAYER], feature, {
        selection: new MemoryFeatureSelection(),
      });
      const toggle = await openToggle(mounted);
      toggle.focus();
      toggle.click();
      await vi.waitFor(() =>
        expect(toggle.getAttribute("aria-pressed")).toBe("true"),
      );
      expect(document.activeElement).toBe(toggle);
    });

    it("follows the store when the page changes it, without a word", async () => {
      const selection = new MemoryFeatureSelection();
      const mounted = await identifyMap([SAMPLE_FEED_LAYER], feature, {
        selection,
      });
      const toggle = await openToggle(mounted);
      selection.replace([REFERENCE]);
      await vi.waitFor(() =>
        expect(toggle.getAttribute("aria-pressed")).toBe("true"),
      );
      expect(spoken(mounted.element)).not.toContain("selected.");
    });

    it("refuses a feature past the limit with the limit message, and stays not pressed", async () => {
      const selection = new MemoryFeatureSelection({ limit: 1 });
      selection.replace([{ layerId: POINTS, featureId: "other" }]);
      const mounted = await identifyMap([SAMPLE_FEED_LAYER], feature, {
        selection,
      });
      const toggle = await openToggle(mounted);

      toggle.click();

      await hears(
        mounted.element,
        "The selection holds 1 at most. Nothing was added.",
      );
      expect(selection.getState()).toHaveLength(1);
      expect(toggle.getAttribute("aria-pressed")).toBe("false");
    });

    it("is not offered when the page gives no store", async () => {
      const mounted = await identifyMap([SAMPLE_FEED_LAYER], feature);
      await vi.waitFor(() =>
        expect(mounted.adapter().featuresOf(POINTS)).toHaveLength(1),
      );
      mounted.adapter().simulateFeatureTap(POINTS, "a");
      await sheetSays(mounted.element, "Alpha");
      expect(
        mounted.element.querySelector('[data-testid="feature-card-select"]'),
      ).toBeNull();
    });

    it("is not offered on the card of what a tile layer found", async () => {
      const mounted = await identifyMap(
        [SAMPLE_IDENTIFY_LAYER],
        (source) =>
          source.setIdentified(FLOOD, [samplePoint("a", { title: "Gauge 4" })]),
        { selection: new MemoryFeatureSelection() },
      );
      mounted.adapter().simulateClick(PLACE);
      await sheetSays(mounted.element, "Gauge 4");
      expect(
        mounted.element.querySelector('[data-testid="feature-card-select"]'),
      ).toBeNull();
    });

    it("is reached by the I key as by a tap", async () => {
      const selection = new MemoryFeatureSelection();
      const mounted = await identifyMap([SAMPLE_FEED_LAYER], feature, {
        selection,
      });
      await vi.waitFor(() =>
        expect(mounted.adapter().featuresOf(POINTS)).toHaveLength(1),
      );
      mounted.adapter().simulateFeatureHits([REFERENCE]);
      await sheetSays(mounted.element, "Alpha");
      (await button(mounted.element, "Close")).click();
      await vi.waitFor(() =>
        expect(sheetState(mounted.element)).toBe("closed"),
      );
      press(await region(mounted.element), "i");
      const toggle = await testId(mounted.element, "feature-card-select");
      toggle.click();
      expect(selection.getState()).toEqual([REFERENCE]);
    });
  });
});
