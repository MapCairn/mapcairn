// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
/**
 * The draw and directions tools as a mounted map wires them: what each press,
 * click and key reaches, what is drawn and credited, and what is let go of.
 */
import {
  createFakeMapAdapterFactory,
  createFakeServices,
  decodeShapes,
  emptyLayerCatalog,
  FakeClipboard,
  FakeFileOpener,
  FakeLayerSource,
  type FakeMapAdapter,
  FakeRoutingProvider,
  FakeThemeSource,
  MemorySettingsStore,
  MemoryUrlState,
  SAMPLE_FEED_LAYER,
  type Services,
  samplePoint,
} from "@mapcairn/core";
import { parseColor, toHex, tokenValues } from "@mapcairn/theme";
import { afterEach, describe, expect, it, vi } from "vitest";
import { SAVE_VIEW_DELAY_MS } from "../controller/linkAndSavedView";
import { defineMapCairnElement } from "./defineMapCairnElement";
import {
  button,
  container,
  destroyMounted,
  drawn,
  type Harness,
  harness,
  hasButton,
  mount,
  mountOn,
  remember,
  testDefaults,
} from "./elementTestHarness";
import type { MapCairnMapElement } from "./elementTypes";
import { mountMapCairnWith } from "./mount";
import type { MapCairnOptions, MapHandle } from "./types";

afterEach(destroyMounted);
afterEach(() => {
  vi.useRealTimers();
});

/** A shared link's shapes, as written: one line across the antimeridian. */
const LINKED_SHAPES = "lgkh9BgkztgBA_nm7gC";
const TOOLBAR = '[data-testid="draw-toolbar"]';
const STATUS = '[data-testid="draw-status"]';
const PANEL = '[data-testid="directions-panel"]';
const MEMBERS = { timeout: 3000 };

interface Mounted {
  readonly element: HTMLElement;
  readonly handle: MapHandle;
  readonly adapter: () => FakeMapAdapter;
}

async function drawnMap(
  options: MapCairnOptions,
  services: Partial<Services> = {},
  tools: Harness = harness(),
): Promise<Mounted> {
  const element = container();
  const handle = remember(
    mount(element, options, {
      ...tools.dependencies,
      decorateServices: (built: Services) => ({ ...built, ...services }),
    }),
  );
  await drawn(handle);
  return {
    element,
    handle,
    adapter: () => tools.adapters[0] as FakeMapAdapter,
  };
}

function find(element: HTMLElement, selector: string): Promise<HTMLElement> {
  return vi.waitFor(() => {
    const found = element.querySelector<HTMLElement>(selector);
    expect(found, selector).not.toBeNull();
    return found as HTMLElement;
  });
}

function testId(element: HTMLElement, id: string): Promise<HTMLElement> {
  return find(element, `[data-testid="${id}"]`);
}

function gone(element: HTMLElement, selector: string): Promise<void> {
  return vi.waitFor(() =>
    expect(element.querySelector(selector), selector).toBeNull(),
  );
}

function says(element: HTMLElement, id: string, text: string): Promise<void> {
  return vi.waitFor(
    () =>
      expect(
        element.querySelector(`[data-testid="${id}"]`)?.textContent,
      ).toContain(text),
    MEMBERS,
  );
}

function press(target: Element, key: string): KeyboardEvent {
  const event = new KeyboardEvent("keydown", {
    key,
    bubbles: true,
    cancelable: true,
  });
  target.dispatchEvent(event);
  return event;
}

const region = (element: HTMLElement) => find(element, "[data-map-host]");
const sheet = (element: HTMLElement) => find(element, '[data-chrome="sheet"]');
const sheetTitle = async (element: HTMLElement) =>
  (await sheet(element)).querySelector("h2")?.textContent;
const spoken = (element: HTMLElement) =>
  [...element.querySelectorAll('[data-testid^="live-region-"]')]
    .map((node) => node.textContent)
    .join(" ");
function typeInto(input: HTMLInputElement, text: string): void {
  Object.getOwnPropertyDescriptor(
    HTMLInputElement.prototype,
    "value",
  )?.set?.call(input, text);
  input.dispatchEvent(new Event("input", { bubbles: true }));
}

const creditsText = (element: HTMLElement) =>
  element.querySelector('[data-chrome="attribution-popover"]')?.textContent ??
  "";

async function startDrawing(mounted: Mounted): Promise<HTMLElement> {
  const opener = await button(mounted.element, "Draw");
  opener.focus();
  opener.click();
  await find(mounted.element, TOOLBAR);
  return opener;
}

async function drawTwoPoints(mounted: Mounted): Promise<void> {
  await startDrawing(mounted);
  mounted.adapter().simulateClick({ lat: 1, lng: 1 });
  await says(mounted.element, "draw-status", "Line 1, 1 point");
  mounted.adapter().simulateClick({ lat: 1, lng: 2 });
  await says(mounted.element, "draw-status", "Line 1, 2 points");
}

/** Draws a finished point, which is selected and has a handle. */
async function drawAPoint(mounted: Mounted): Promise<void> {
  await startDrawing(mounted);
  (await testId(mounted.element, "draw-mode-point")).click();
  await vi.waitFor(() =>
    expect(
      mounted.element
        .querySelector('[data-testid="draw-mode-point"]')
        ?.getAttribute("aria-checked"),
    ).toBe("true"),
  );
  mounted.adapter().simulateClick({ lat: 5, lng: 5 });
  await says(mounted.element, "draw-status", "Point 1");
}

describe("the draw tool on a mounted map", () => {
  it("is not there when the tool is not named", async () => {
    const { element } = await drawnMap({ tools: ["settings"] });
    await button(element, "Settings");
    expect(element.querySelector('[data-focus-target="draw"]')).toBeNull();
  });

  it("opens from its button, which says it is on, and closes from it", async () => {
    const mounted = await drawnMap({ tools: ["draw"] });
    const opener = await startDrawing(mounted);
    expect(opener.getAttribute("aria-pressed")).toBe("true");
    opener.click();
    await gone(mounted.element, TOOLBAR);
    expect(opener.getAttribute("aria-pressed")).toBe("false");
  });

  it("shows the crosshair cursor while it takes the taps, as measuring does", async () => {
    const mounted = await drawnMap({ tools: ["draw"] });
    const map = await region(mounted.element);
    const plain = map.className;
    const opener = await startDrawing(mounted);
    await vi.waitFor(() => expect(map.className).not.toBe(plain));
    opener.click();
    await vi.waitFor(() => expect(map.className).toBe(plain));
  });

  it("draws a shape from clicks on the map, which the page still hears of", async () => {
    const mounted = await drawnMap({ tools: ["draw"] });
    const clicks: unknown[] = [];
    mounted.handle.on("click", (position) => clicks.push(position));
    await drawTwoPoints(mounted);
    await testId(mounted.element, "draw-overlay");
    expect(clicks).toHaveLength(2);
  });

  it("gives the map the handles of the selected shape, and moves a vertex dragged by one", async () => {
    const mounted = await drawnMap({ tools: ["draw"] });
    await drawAPoint(mounted);
    await vi.waitFor(() =>
      expect(mounted.adapter().editHandles()).not.toHaveLength(0),
    );
    mounted.adapter().simulatePointerDown({ lat: 5, lng: 5 });
    mounted.adapter().simulatePointerMove({ lat: 9, lng: 9 });
    mounted.adapter().simulatePointerUp({ lat: 9, lng: 9 });
    await vi.waitFor(() =>
      expect(mounted.adapter().editHandles()[0]?.position).toEqual({
        lat: 9,
        lng: 9,
      }),
    );
  });

  it("draws the selected shape's handle over the map, larger while a mouse is over it", async () => {
    const mounted = await drawnMap({ tools: ["draw"] });
    await drawAPoint(mounted);
    const handle = await testId(mounted.element, "draw-handle");
    expect(handle.getAttribute("data-hovered")).toBe("false");
    expect(
      (await testId(mounted.element, "draw-shape")).getAttribute(
        "data-selected",
      ),
    ).toBe("true");
    await vi.waitFor(() =>
      expect(mounted.adapter().editHandles()).not.toHaveLength(0),
    );
    mounted.adapter().simulatePointerMove({ lat: 5, lng: 5 });
    await vi.waitFor(() =>
      expect(
        mounted.element
          .querySelector('[data-testid="draw-handle"]')
          ?.getAttribute("data-hovered"),
      ).toBe("true"),
    );
  });

  it("takes the draw keys on the map region, and keeps the tool open when Escape drops the shape", async () => {
    const mounted = await drawnMap({ tools: ["draw"] });
    await startDrawing(mounted);
    const map = await region(mounted.element);
    expect(press(map, " ").defaultPrevented).toBe(true);
    await says(mounted.element, "draw-status", "Line 1, 1 point");
    press(map, "Escape");
    await says(mounted.element, "draw-status", "Nothing drawn yet");
    expect(mounted.element.querySelector(TOOLBAR)).not.toBeNull();
    press(map, "Escape");
    await gone(mounted.element, TOOLBAR);
  });

  it("leaves the map's keys alone while the tool is closed", async () => {
    const mounted = await drawnMap({ tools: ["draw"] });
    const map = await region(mounted.element);

    expect(press(map, " ").defaultPrevented).toBe(false);

    await startDrawing(mounted);
    expect(press(map, " ").defaultPrevented).toBe(true);
  });

  it("closes with Escape from the toolbar, with focus back on Draw", async () => {
    const mounted = await drawnMap({ tools: ["draw"] });
    const opener = await startDrawing(mounted);
    press(await testId(mounted.element, "draw-done"), "Escape");
    await gone(mounted.element, TOOLBAR);
    await vi.waitFor(() => expect(document.activeElement).toBe(opener));
  });

  it("keeps focus in the toolbar when Escape from a point button deselects the point", async () => {
    const mounted = await drawnMap({ tools: ["draw"] });
    await startDrawing(mounted);
    for (const lng of [1, 2, 3]) {
      mounted.adapter().simulateClick({ lat: 1, lng });
    }
    await says(mounted.element, "draw-status", "Line 1, 3 points");
    (await testId(mounted.element, "draw-done")).click();
    (await testId(mounted.element, "draw-vertex-next")).click();
    const add = await testId(mounted.element, "draw-vertex-insert");
    add.focus();

    press(add, "Escape");

    await vi.waitFor(() =>
      expect(
        mounted.element.querySelector('[data-testid="draw-point-reason"]')
          ?.textContent,
      ).toBe("Select a point first"),
    );
    expect(document.activeElement).not.toBe(document.body);
    expect(mounted.element.contains(document.activeElement)).toBe(true);
  });

  it("lists the draw keys in the map's instructions only while drawing", async () => {
    const mounted = await drawnMap({ tools: ["draw"] });
    const map = await region(mounted.element);
    const help = () =>
      document.getElementById(map.getAttribute("aria-describedby") ?? "")
        ?.textContent ?? "";
    expect(help()).not.toContain("Space");
    const opener = await startDrawing(mounted);
    await vi.waitFor(() => expect(help()).toContain("Space"));
    opener.click();
    await vi.waitFor(() => expect(help()).not.toContain("Space"));
  });

  it("lists the drawing keys in Help", async () => {
    const mounted = await drawnMap({ tools: ["draw", "settings"] });
    (await button(mounted.element, "Settings")).click();
    await testId(mounted.element, "help-drawing");
  });

  it("drops an unfinished shape when Draw closes the tool", async () => {
    const mounted = await drawnMap({ tools: ["draw"] });
    await drawTwoPoints(mounted);
    await testId(mounted.element, "draw-overlay");
    (await button(mounted.element, "Draw")).click();
    await gone(mounted.element, TOOLBAR);
    await gone(mounted.element, '[data-testid="draw-overlay"]');
    await startDrawing(mounted);
    await says(mounted.element, "draw-status", "Nothing drawn yet");
  });

  it("keeps the shapes on the map once the tool has closed", async () => {
    const mounted = await drawnMap({ tools: ["draw"] });
    await drawAPoint(mounted);
    (await testId(mounted.element, "draw-done")).click();
    await gone(mounted.element, TOOLBAR);
    await testId(mounted.element, "draw-overlay");
    await vi.waitFor(() =>
      expect(mounted.adapter().editHandles()).toHaveLength(0),
    );
  });

  it("keeps the unfinished shape under Settings, and resumes with focus on Shapes", async () => {
    const mounted = await drawnMap({ tools: ["draw", "settings"] });
    await drawTwoPoints(mounted);
    (await button(mounted.element, "Settings")).click();
    await gone(mounted.element, TOOLBAR);
    press(await sheet(mounted.element), "Escape");
    await says(mounted.element, "draw-status", "Line 1, 2 points");
    await vi.waitFor(() =>
      expect(document.activeElement).toBe(
        mounted.element.querySelector('[data-testid="draw-shapes"]'),
      ),
    );
  });

  it("opens a sheet of the Shapes section alone from its toolbar without Map options, under a title of its own", async () => {
    const mounted = await drawnMap({ tools: ["draw"] });
    await drawTwoPoints(mounted);
    (await testId(mounted.element, "draw-shapes")).click();
    const content = await testId(mounted.element, "sheet-content");
    expect(await sheetTitle(mounted.element)).toBe("Shapes and export");
    expect(
      [...content.querySelectorAll("[data-testid^='sheet-section-']")].map(
        (node) => node.getAttribute("data-testid"),
      ),
    ).toEqual(["sheet-section-shapes"]);
    // The sheet focuses its title as it opens.
    await vi.waitFor(() =>
      expect(document.activeElement?.textContent).toBe("Shapes and export"),
    );
    expect(content.querySelector("h3")?.textContent).toBe("Shapes");
    (await button(mounted.element, "Close")).click();
    await says(mounted.element, "draw-status", "Line 1, 2 points");
    await vi.waitFor(() =>
      expect(document.activeElement).toBe(
        mounted.element.querySelector('[data-testid="draw-shapes"]'),
      ),
    );
  });

  it("opens Shapes on the Draw tool's own sheet, even when the map has the Layers panel", async () => {
    const mounted = await drawnMap({ tools: ["draw", "layers"] });
    await startDrawing(mounted);
    (await testId(mounted.element, "draw-shapes")).click();
    await testId(mounted.element, "sheet-section-shapes");
    expect(await sheetTitle(mounted.element)).toBe("Shapes and export");
    expect(
      mounted.element.querySelector('[data-testid="sheet-section-basemap"]'),
    ).toBeNull();
  });

  it("puts no Shapes section in the Layers panel", async () => {
    const mounted = await drawnMap({ tools: ["draw", "layers"] });
    (await button(mounted.element, "Layers")).click();
    await testId(mounted.element, "sheet-section-basemap");
    expect(
      mounted.element.querySelector('[data-testid="sheet-section-shapes"]'),
    ).toBeNull();
  });

  it("draws the shapes into a saved image of the map", async () => {
    const mounted = await drawnMap({ tools: ["draw", "layers"] });
    await drawAPoint(mounted);
    const image = vi.spyOn(mounted.adapter(), "toImage");
    (await button(mounted.element, "Layers")).click();
    (await testId(mounted.element, "save-image-button")).click();
    await vi.waitFor(() => expect(image).toHaveBeenCalled());
    expect(image.mock.calls[0]?.[0]).toHaveProperty("drawing");
  });

  it("takes a tap on a layer for itself, so the page hears no featureClick", async () => {
    await expectNoFeatureClickUnder("Draw", ["draw", "layers"]);
  });
});

/** Turns a layer on, opens the tool named, and taps a point of the layer. */
async function expectNoFeatureClickUnder(
  opener: string,
  tools: MapCairnOptions["tools"],
): Promise<void> {
  const source = new FakeLayerSource();
  source.setFeatures(SAMPLE_FEED_LAYER.id, [
    samplePoint("a", { value: 3, kind: "keep" }),
  ]);
  const mounted = await drawnMap({
    tools: tools ?? [],
    layers: [SAMPLE_FEED_LAYER],
    services: {
      layerSource: source,
      routing: new FakeRoutingProvider(),
    },
  });
  const taps = vi.fn();
  mounted.handle.on("featureClick", taps);
  (await button(mounted.element, "Layers")).click();
  (
    await find(
      mounted.element,
      `[data-testid="layer-${SAMPLE_FEED_LAYER.id}"] [role="switch"]`,
    )
  ).click();
  await vi.waitFor(() =>
    expect(mounted.adapter().featuresOf(SAMPLE_FEED_LAYER.id)).toHaveLength(1),
  );
  mounted.adapter().simulateFeatureClick(SAMPLE_FEED_LAYER.id, "a");
  expect(taps).toHaveBeenCalledTimes(1);
  (await button(mounted.element, "Close")).click();
  const tool = await button(mounted.element, opener);
  tool.click();
  await vi.waitFor(() =>
    expect(
      tool.getAttribute("aria-pressed") ?? tool.getAttribute("aria-expanded"),
    ).toBe("true"),
  );
  mounted.adapter().simulateFeatureClick(SAMPLE_FEED_LAYER.id, "a");
  expect(taps).toHaveBeenCalledTimes(1);
}

describe("a shared link's shapes on a mounted map", () => {
  const linked = () => new MemoryUrlState({ shapes: LINKED_SHAPES });

  it("are loaded and announced with the draw tool", async () => {
    const mounted = await drawnMap({ tools: ["draw"] }, { url: linked() });
    await testId(mounted.element, "draw-overlay");
    await vi.waitFor(
      () =>
        expect(spoken(mounted.element)).toContain(
          "1 shape loaded from the link.",
        ),
      MEMBERS,
    );
  });

  // What is said of them comes only from loading them, so shapes that are not
  // loaded are not spoken of either.
  it("are not loaded without the draw tool", async () => {
    const mounted = await drawnMap({ tools: ["layers"] }, { url: linked() });
    // A pin is drawn on the layer the shapes would be on, which draws what it
    // holds at once: shapes that had been loaded would be there with it.
    press(await region(mounted.element), "p");
    await testId(mounted.element, "pin-marker");
    expect(
      mounted.element.querySelector('[data-testid="draw-overlay"]'),
    ).toBeNull();
  });

  it("are copied back in the link in the same words, with the view and basemap of a map that has not moved", async () => {
    const clipboard = new FakeClipboard();
    const mounted = await drawnMap(
      { tools: ["draw"] },
      { url: linked(), clipboard },
    );
    await startDrawing(mounted);
    (await testId(mounted.element, "draw-shapes")).click();
    (await testId(mounted.element, "shapes-copy-link")).click();
    await vi.waitFor(() => expect(clipboard.written).toHaveLength(1));
    expect(clipboard.written[0]).toBe(
      "https://mapcairn.example/#map=2.00/20.00000/0.00000&basemap=bright&shapes=lgkh9BgkztgBA_nm7gC",
    );
    expect(decodeShapes(LINKED_SHAPES)?.[0]?.kind).toBe("line");
  });

  it("are offered no Copy link, and the note speaks of none, where the clipboard or the address stands in", async () => {
    for (const port of ["clipboard", "url"] as const) {
      const tools = harness();
      const element = container();
      const defaults = testDefaults(tools.dependencies);
      await drawn(
        remember(
          mountMapCairnWith(
            element,
            { tools: ["draw"] },
            { ...defaults, standIns: () => new Set([port]) },
          ),
        ),
      );
      (await button(element, "Draw")).click();
      (await testId(element, "draw-shapes")).click();
      const section = await testId(element, "sheet-section-shapes");
      await testId(element, "shapes-export-geojson");
      expect(
        element.querySelector('[data-testid="shapes-copy-link"]'),
        port,
      ).toBeNull();
      expect(section.textContent).toContain("Nothing is uploaded.");
      expect(section.textContent).not.toContain("link");
    }
  });
});

describe("the Shapes section's inputs on a mounted map", () => {
  const linked = () => new MemoryUrlState({ shapes: LINKED_SHAPES });

  async function shapesSection(
    services: Partial<Services>,
  ): Promise<HTMLElement> {
    const mounted = await drawnMap(
      { tools: ["draw"] },
      { url: linked(), ...services },
    );
    await startDrawing(mounted);
    (await testId(mounted.element, "draw-shapes")).click();
    await testId(mounted.element, "shapes-export-geojson");
    return mounted.element;
  }

  it("offers an import only where the page gave a file opener", async () => {
    const without = await shapesSection({ fileOpener: undefined });
    expect(without.querySelector('[data-testid="shapes-import"]')).toBeNull();
    destroyMounted();
    const given = await shapesSection({ fileOpener: new FakeFileOpener() });
    await testId(given, "shapes-import");
  });

  it("fits the map to what an import added", async () => {
    const fileOpener = new FakeFileOpener();
    const mounted = await drawnMap(
      { tools: ["draw"] },
      { url: new MemoryUrlState(), fileOpener },
    );
    await startDrawing(mounted);
    (await testId(mounted.element, "draw-shapes")).click();
    const fit = vi.spyOn(mounted.adapter(), "fitBounds");
    (await testId(mounted.element, "shapes-import")).click();
    fileOpener.choose({ name: "a.wkt", text: "POINT (151.2 -33.9)" });
    await vi.waitFor(() => expect(fit).toHaveBeenCalled());
  });

  it("shows lengths in the units the settings hold, and follows a change", async () => {
    const settings = new MemorySettingsStore({ initial: { units: "metric" } });
    const element = await shapesSection({ settings });
    const row = () =>
      element.querySelector('[data-testid="shapes-row"]')?.textContent ?? "";
    await vi.waitFor(() => expect(row()).toMatch(/\bkm\b/));
    settings.set({ units: "imperial" });
    await vi.waitFor(() => expect(row()).toMatch(/\bmi\b/));
  });
});

async function startDirections(mounted: Mounted): Promise<HTMLElement> {
  const opener = await button(mounted.element, "Directions");
  opener.focus();
  opener.click();
  await find(mounted.element, PANEL);
  return opener;
}

async function routed(
  routing: FakeRoutingProvider,
  options: MapCairnOptions = {},
  services: Partial<Services> = {},
): Promise<Mounted> {
  const mounted = await drawnMap(
    {
      tools: ["directions"],
      ...options,
      services: { routing },
    },
    services,
  );
  await startDirections(mounted);
  mounted.adapter().simulateClick({ lat: 1, lng: 1 });
  mounted.adapter().simulateClick({ lat: 1, lng: 2 });
  await vi.waitFor(() =>
    expect(
      mounted.element.querySelectorAll('[data-testid="directions-stop-row"]'),
    ).toHaveLength(2),
  );
  return mounted;
}

async function askForRoute(mounted: Mounted): Promise<void> {
  (await testId(mounted.element, "directions-get-route")).click();
}

describe("the directions tool on a mounted map", () => {
  it("is left out without a routing provider, with the warning", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const { element } = await drawnMap({ tools: ["directions", "settings"] });
    await button(element, "Settings");
    expect(hasButton(element, "Directions")).toBe(false);
    expect(warn).toHaveBeenCalledWith(
      expect.stringContaining('"directions" needs a routing provider'),
    );
  });

  it("is not there when the tool is not named, even with a provider", async () => {
    const { element } = await drawnMap({
      tools: ["settings"],
      services: { routing: new FakeRoutingProvider() },
    });
    await button(element, "Settings");
    expect(hasButton(element, "Directions")).toBe(false);
  });

  it("opens its panel in the sheet its button controls, titled Directions, with the crosshair", async () => {
    const mounted = await drawnMap({
      tools: ["directions"],
      services: { routing: new FakeRoutingProvider() },
    });
    const map = await region(mounted.element);
    const plain = map.className;
    const opener = await startDirections(mounted);
    expect(opener.getAttribute("aria-expanded")).toBe("true");
    const panel = await sheet(mounted.element);
    expect(opener.getAttribute("aria-controls")).toBe(panel.id);
    expect(panel.id).not.toBe("");
    expect(await sheetTitle(mounted.element)).toBe("Directions");
    expect(
      mounted.element.querySelector('[data-testid="sheet-content"]'),
    ).toBeNull();
    await testId(mounted.element, "directions-crosshair");
    expect(map.className).not.toBe(plain);
  });

  it("adds stops from clicks, draws them and the route it asks the provider for", async () => {
    const routing = new FakeRoutingProvider();
    const mounted = await routed(routing);
    await testId(mounted.element, "directions-overlay");
    expect(
      mounted.element.querySelectorAll('[data-testid="directions-stop"]'),
    ).toHaveLength(2);
    expect(routing.routeCalls).toHaveLength(0);
    await askForRoute(mounted);
    await testId(mounted.element, "directions-result");
    expect(routing.routeCalls[0]?.stops).toEqual([
      { lat: 1, lng: 1 },
      { lat: 1, lng: 2 },
    ]);
    await vi.waitFor(() =>
      expect(
        mounted
          .adapter()
          .drawnLayers()
          .map((l) => l.id),
      ).toContain(":route"),
    );
  });

  it("draws the route again in the dark route blue when the system turns dark", async () => {
    const theme = new FakeThemeSource("light");
    const mounted = await routed(
      new FakeRoutingProvider(),
      { basemap: "liberty" },
      { theme },
    );
    await askForRoute(mounted);
    await testId(mounted.element, "directions-result");
    const set = vi.spyOn(mounted.adapter(), "setShapeLayer");

    theme.setSystemTheme("dark");

    await vi.waitFor(() =>
      expect(set.mock.calls.find(([id]) => id === ":route")?.[1]?.color).toBe(
        toHex(parseColor(tokenValues.themeValues.dark.color.mapRoute)),
      ),
    );
  });

  it("draws the route again in the dark route blue when only the system theme changes, with a saved basemap", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    const theme = new FakeThemeSource("light");
    const settings = new MemorySettingsStore({
      initial: { basemapId: "liberty", theme: "system" },
    });
    const mounted = await routed(
      new FakeRoutingProvider(),
      {},
      {
        theme,
        settings,
      },
    );
    await askForRoute(mounted);
    await testId(mounted.element, "directions-result");
    const lightRoute = toHex(
      parseColor(tokenValues.themeValues.light.color.mapRoute),
    );
    await vi.waitFor(() =>
      expect(
        mounted
          .adapter()
          .drawnLayers()
          .map((layer) => layer.id),
      ).toContain(":route"),
    );
    // The map has settled once it has saved the view the route fitted to,
    // which would otherwise redraw the route on its own. The save waits for a
    // quiet spell, so the clock is moved past it instead of waited out.
    await vi.advanceTimersByTimeAsync(SAVE_VIEW_DELAY_MS);
    expect(settings.get().lastView?.center.lng).toBeCloseTo(1.5);
    const set = vi.spyOn(mounted.adapter(), "setShapeLayer");
    const settingsChanged = vi.fn();
    settings.subscribe(settingsChanged);

    theme.setSystemTheme("dark");

    await vi.waitFor(() =>
      expect(set.mock.calls.find(([id]) => id === ":route")?.[1]?.color).toBe(
        toHex(parseColor(tokenValues.themeValues.dark.color.mapRoute)),
      ),
    );
    expect(lightRoute).not.toBe(
      set.mock.calls.find(([id]) => id === ":route")?.[1]?.color,
    );
    // Only the system theme changed: no setting moved to cause the redraw.
    expect(settingsChanged.mock.calls).toEqual([]);
  });

  it("closes with Escape from the panel, keeping the stops, with focus back on Directions", async () => {
    const mounted = await routed(new FakeRoutingProvider());
    const opener = await button(mounted.element, "Directions");
    press(await testId(mounted.element, "directions-get-route"), "Escape");
    await gone(mounted.element, PANEL);
    await vi.waitFor(() => expect(document.activeElement).toBe(opener));
    expect(
      mounted.element.querySelectorAll('[data-testid="directions-stop"]'),
    ).toHaveLength(2);
    await gone(mounted.element, '[data-testid="directions-crosshair"]');
  });

  it("closes with the sheet's Close button, keeping its title", async () => {
    const mounted = await routed(new FakeRoutingProvider());
    (await button(mounted.element, "Close")).click();
    await gone(mounted.element, PANEL);
    expect(await sheetTitle(mounted.element)).toBe("Directions");
  });

  it("adds a stop at the place the map shows at the middle of what the sheet leaves free", async () => {
    const mounted = await drawnMap({
      tools: ["directions"],
      services: { routing: new FakeRoutingProvider() },
    });
    await startDirections(mounted);
    const place = { lat: 12.5, lng: 34.5 };
    vi.spyOn(mounted.adapter(), "unproject").mockReturnValue(place);

    (await testId(mounted.element, "directions-add-center")).click();

    await says(mounted.element, "directions-stops", "12.5");
  });

  it("offers the dropped pin as a stop", async () => {
    const mounted = await drawnMap({
      tools: ["directions", "layers"],
      services: { routing: new FakeRoutingProvider() },
    });
    await startDirections(mounted);
    press(await region(mounted.element), "p");
    (await testId(mounted.element, "directions-add-pin")).click();
    await says(mounted.element, "directions-stops", "Dropped pin");
  });

  it("takes a tap on a layer for itself, so the page hears no featureClick", async () => {
    await expectNoFeatureClickUnder("Directions", ["directions", "layers"]);
  });

  it("offers a place search, which asks the search provider the page gave", async () => {
    const search = {
      search: vi.fn(() => Promise.resolve([])),
      reverse: () => Promise.resolve(null),
    };
    const mounted = await drawnMap({
      tools: ["directions"],
      services: { routing: new FakeRoutingProvider(), search },
    });
    await startDirections(mounted);
    typeInto(
      (await testId(
        mounted.element,
        "directions-search-input",
      )) as HTMLInputElement,
      "Ben Nevis",
    );
    const submit = await testId(mounted.element, "directions-search-submit");
    await vi.waitFor(() =>
      expect(submit.getAttribute("aria-disabled")).toBeNull(),
    );
    submit.click();
    await vi.waitFor(() =>
      expect(search.search).toHaveBeenCalledWith(
        "Ben Nevis",
        expect.anything(),
      ),
    );
  });

  it("has no place search where the search provider stands in", async () => {
    const tools = harness();
    const element = container();
    await drawn(
      remember(
        mountMapCairnWith(
          element,
          {
            tools: ["directions"],
            services: { routing: new FakeRoutingProvider() },
          },
          {
            ...testDefaults(tools.dependencies),
            standIns: () => new Set(["search"]),
          },
        ),
      ),
    );
    (await button(element, "Directions")).click();
    await testId(element, "directions-panel");
    await testId(element, "directions-get-route");
    expect(
      element.querySelector('[data-testid="directions-search-input"]'),
    ).toBeNull();
  });
});

describe("the routing credits on a mounted map", () => {
  const credited = () => {
    const routing = new FakeRoutingProvider();
    Object.assign(routing, {
      credits: [
        { text: "© OpenStreetMap contributors", href: "https://osm.example" },
        { text: "Routes by Example", href: "https://routes.example/terms" },
        { text: { key: "my.fix", text: "Fix the route data" } },
        { text: "tools.directions.getRoute" },
        { text: "Unsafe address", href: "javascript:alert(1)" },
      ],
    });
    return routing;
  };

  it("are listed while a route is drawn, in the active language, and not before or after", async () => {
    const mounted = await routed(credited());
    expect(creditsText(mounted.element)).not.toContain("Routes by Example");
    await askForRoute(mounted);
    await vi.waitFor(() =>
      expect(creditsText(mounted.element)).toContain("Routes by Example"),
    );
    const text = creditsText(mounted.element);
    expect(text).toContain("Fix the route data");
    expect(text).toContain("Get route");
    expect(text).not.toContain("tools.directions.getRoute");
    const links = [
      ...mounted.element.querySelectorAll<HTMLAnchorElement>(
        '[data-chrome="attribution-popover"] a',
      ),
    ].map((link) => link.getAttribute("href"));
    expect(links).toContain("https://routes.example/terms");
    expect(text).toContain("Unsafe address");
    expect(links.join(" ")).not.toContain("javascript:");
    (await testId(mounted.element, "directions-clear")).click();
    await vi.waitFor(() =>
      expect(creditsText(mounted.element)).not.toContain("Routes by Example"),
    );
  });

  it("are listed while a travel time area is drawn", async () => {
    const mounted = await drawnMap({
      tools: ["directions"],
      services: { routing: credited() },
    });
    await startDirections(mounted);
    mounted.adapter().simulateClick({ lat: 1, lng: 1 });
    await testId(mounted.element, "directions-stop-row");
    expect(creditsText(mounted.element)).not.toContain("Routes by Example");
    (await testId(mounted.element, "directions-area-5")).click();
    await testId(mounted.element, "directions-area");
    await vi.waitFor(() =>
      expect(creditsText(mounted.element)).toContain("Routes by Example"),
    );
  });

  it("stay while the panel is closed and the route is still drawn", async () => {
    const mounted = await routed(credited());
    await askForRoute(mounted);
    await testId(mounted.element, "directions-result");
    (await button(mounted.element, "Close")).click();
    await gone(mounted.element, PANEL);
    expect(creditsText(mounted.element)).toContain("Routes by Example");
  });

  it("list a credit the basemap already gives once", async () => {
    const mounted = await routed(credited());
    await askForRoute(mounted);
    await testId(mounted.element, "directions-result");
    await vi.waitFor(() =>
      expect(creditsText(mounted.element)).toContain("Routes by Example"),
    );
    expect(
      creditsText(mounted.element).split("OpenStreetMap contributors"),
    ).toHaveLength(2);
  });

  it("are read when they are drawn, so a provider may learn them from its answer", async () => {
    const routing = new FakeRoutingProvider();
    const mounted = await routed(routing);
    Object.assign(routing, { credits: [{ text: "Learned on the way" }] });
    await askForRoute(mounted);
    await vi.waitFor(() =>
      expect(creditsText(mounted.element)).toContain("Learned on the way"),
    );
  });
});

describe("two maps with these tools", () => {
  it("keep their own shapes and stops, and speak in their own live regions", async () => {
    const first = await drawnMap({
      tools: ["draw", "directions"],
      label: "North",
      services: { routing: new FakeRoutingProvider() },
    });
    const second = await drawnMap({
      tools: ["draw", "directions"],
      label: "South",
      services: { routing: new FakeRoutingProvider() },
    });
    const controls = await Promise.all(
      [first, second].map(async (mounted) =>
        (await button(mounted.element, "Directions")).getAttribute(
          "aria-controls",
        ),
      ),
    );
    expect(controls[0]).not.toBe(controls[1]);
    await startDirections(first);
    first.adapter().simulateClick({ lat: 1, lng: 1 });
    await vi.waitFor(
      () => expect(spoken(first.element)).toContain("Stop A added"),
      MEMBERS,
    );
    expect(spoken(second.element).trim()).toBe("");
    expect(
      second.element.querySelector('[data-testid="directions-stop"]'),
    ).toBeNull();
    await startDrawing(second);
    second.adapter().simulateClick({ lat: 1, lng: 1 });
    await says(second.element, "draw-status", "Line 1, 1 point");
    expect(first.element.querySelector(STATUS)).toBeNull();
    expect(first.element.querySelector(PANEL)).not.toBeNull();
  });
});

describe("destroying a map with these tools", () => {
  it("aborts a route request that is running, with no error from what it rejects with", async () => {
    const routing = new FakeRoutingProvider();
    routing.holdNextRoute();
    const asked = vi.spyOn(routing, "route");
    const mounted = await routed(routing);
    await askForRoute(mounted);
    await vi.waitFor(() => expect(routing.routeCalls).toHaveLength(1));
    const signal = routing.routeCalls[0]?.signal;
    expect(signal?.aborted).toBe(false);
    const errors = vi.spyOn(console, "error");
    mounted.handle.destroy();
    expect(signal?.aborted).toBe(true);
    // The tool took the rejection first, so what it does with it is done.
    await expect(asked.mock.results[0]?.value).rejects.toMatchObject({
      kind: "aborted",
    });
    expect(mounted.element.childNodes).toHaveLength(0);
    expect(errors).not.toHaveBeenCalled();
  });

  it("releases the drag and hover listeners it took from the engine", async () => {
    const taken: string[] = [];
    const released: string[] = [];
    const tools = harness((onCreate) =>
      createFakeMapAdapterFactory((adapter) => {
        const on = adapter.on.bind(adapter);
        adapter.on = ((event: never, listener: never) => {
          const stop = on(event, listener);
          taken.push(event);
          return () => {
            released.push(event);
            stop();
          };
        }) as typeof adapter.on;
        onCreate(adapter);
      }),
    );
    const mounted = await drawnMap({ tools: ["draw"] }, {}, tools);
    const handles = (events: string[]) =>
      events.filter((event) => event.startsWith("handle")).sort();
    // Only the draw tool listens for a hover; the map listens for drags too.
    await vi.waitFor(() => expect(handles(taken)).toContain("handleHover"));
    expect(handles(taken)).toContain("handleDrag");
    expect(handles(released)).toEqual([]);
    mounted.handle.destroy();
    expect(handles(released)).toEqual(handles(taken));
  });

  it("takes the handles of a selected shape off the map, and lets go of the drag listeners", async () => {
    const mounted = await drawnMap({ tools: ["draw"] });
    await drawAPoint(mounted);
    const adapter = mounted.adapter();
    await vi.waitFor(() => expect(adapter.editHandles()).not.toHaveLength(0));
    const cleared = vi.spyOn(adapter, "setEditHandles");
    const errors = vi.spyOn(console, "error");
    mounted.handle.destroy();
    expect(cleared).toHaveBeenLastCalledWith([]);
    expect(errors).not.toHaveBeenCalled();
  });

  it("is safe before the map is ready", async () => {
    const errors = vi.spyOn(console, "error");
    const element = container();
    const handle = mountOn(element, harness(), {
      tools: ["draw", "directions"],
      services: { routing: new FakeRoutingProvider() },
    });
    const ready = handle.ready.catch((error: unknown) => error);
    handle.destroy();
    await ready;
    expect(element.childNodes).toHaveLength(0);
    expect(errors).not.toHaveBeenCalled();
  });
});

describe("an element that draws its map again", () => {
  const elements: MapCairnMapElement[] = [];
  afterEach(async () => {
    for (const element of elements.splice(0)) {
      element.remove();
    }
    await new Promise((resolve) => setTimeout(resolve, 0));
  });

  it("drops the shapes drawn, as it drops the pin", async () => {
    defineMapCairnElement("test-redraw-draw");
    const element = document.createElement(
      "test-redraw-draw",
    ) as MapCairnMapElement;
    element.getBoundingClientRect = () =>
      ({ height: 300, width: 400 }) as DOMRect;
    const tools = harness();
    element.services = createFakeServices({
      layers: emptyLayerCatalog,
      createMapAdapter: tools.dependencies.createMapAdapter,
    });
    element.setAttribute("tools", "draw");
    elements.push(element);
    document.body.append(element);
    await vi.waitFor(() => expect(element.map).toBeDefined());
    await element.map?.ready;
    (await button(element, "Draw")).click();
    await find(element, TOOLBAR);
    press(await region(element), " ");
    await testId(element, "draw-overlay");
    const first = element.map;
    element.setAttribute("label", "Again");
    await vi.waitFor(() => expect(element.map).not.toBe(first));
    await element.map?.ready;
    await button(element, "Draw");
    expect(element.querySelector('[data-testid="draw-overlay"]')).toBeNull();
    expect(element.querySelector(TOOLBAR)).toBeNull();
  });
});
