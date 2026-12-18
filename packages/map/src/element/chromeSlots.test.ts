// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import {
  createFakeServices,
  DEFAULT_FAKE_VIEW,
  FAKE_VECTOR_BASEMAP,
  FakeMapAdapter,
} from "@mapcairn/core";
import { describe, expect, it, vi } from "vitest";
import { createFocusTargets } from "../chrome/focusTargets";
import { createChromeSession } from "../chrome/MapChrome/chromeSession";
import { testMapContext } from "../chrome/MapChrome/chromeTestHarness";
import type { MapController, MapControllerState } from "../controller/types";
import { paletteShortcutOf } from "../palette/paletteShortcut";
import {
  type BottomCentreUse,
  type ChromeSlotInputs,
  chromeSlots,
  createChromeWords,
  creditsOf,
  sheetTitleOf,
} from "./chromeSlots";
import type { MapTool } from "./tools";

const services = createFakeServices();
const { messages } = services;

/** The key the chrome draws a bottom-centre use under: a banner's own key, else its kind. */
function bottomCentreKey(use: BottomCentreUse): string {
  return use.kind === "banner" ? use.banner.key : use.kind;
}

const CONTROLLER_STATE = {
  banners: { engine: null, connection: null, tileError: false },
  banner: null,
  drawing: false,
  mapOptionsOpen: false,
  settingsOpen: false,
  directionsOpen: false,
  sheetGroup: "map-options",
} as unknown as MapControllerState;

const CONTROLLER = {
  toggleMapOptions: vi.fn(),
  toggleSettings: vi.fn(),
  toggleDirections: vi.fn(),
  toggleDraw: vi.fn(),
  searchFocused: vi.fn(),
  searchBlurred: vi.fn(),
  finishDraw: vi.fn(),
  openShapes: vi.fn(),
  dismissConnectionNotice: vi.fn(),
} as unknown as MapController;

/** The inputs of a map with every tool, with the parts a test does not look at left blank. */
function inputs(more: Partial<ChromeSlotInputs> = {}): ChromeSlotInputs {
  const words = createChromeWords().words({
    messages,
    label: undefined,
    basemap: FAKE_VECTOR_BASEMAP,
    engineCredits: [],
    credits: [],
    creditsLink: undefined,
    layers: [],
  });
  return {
    controller: CONTROLLER,
    state: CONTROLLER_STATE,
    online: true,
    basemaps: undefined as never,
    tools: new Set(["search", "draw", "directions", "settings"]),
    hasLayers: true,
    map: testMapContext(),
    text: {} as ChromeSlotInputs["text"],
    messages,
    announce: vi.fn(),
    reducedMotion: false,
    finePointer: true,
    zoomButtons: null,
    units: "metric",
    routingCredits: undefined,
    searchProvider: services.search,
    suggestionProvider: undefined,
    focus: createFocusTargets(vi.fn()),
    layers: { layers: [], credits: [], retry: vi.fn() } as never,
    draw: {} as never,
    directions: { result: null } as never,
    locate: { state: "idle", locate: vi.fn() } as never,
    cursor: { lat: 1, lng: 2 },
    onCursorLeave: vi.fn(),
    direction: "ltr",
    ids: { sheet: "sheet-1", credits: "credits-1", key: "key-1" },
    lookingUp: false,
    findingLocation: false,
    onNoticeAction: vi.fn(),
    shortcut: paletteShortcutOf("other"),
    onOpenCommands: vi.fn(),
    zoomBy: vi.fn(),
    words,
    ...more,
  };
}

/** The chrome's state in the panel layout, 1024 by 768. */
function chromeState(more: Partial<ReturnType<typeof stateOf>> = {}) {
  return { ...stateOf(), ...more };
}
function stateOf() {
  return createChromeSession().getState();
}

describe("chromeSlots, for what the chrome measured", () => {
  it("gives the key the chrome's size, and no key without layers", () => {
    const slots = chromeSlots(inputs());
    expect(
      slots.mapKey?.(chromeState({ width: 390, height: 800 }))?.viewport,
    ).toEqual({ width: 390, height: 800 });
    expect(chromeSlots(inputs({ hasLayers: false })).mapKey).toBeUndefined();
  });

  it("limits the end stack to the height the chrome leaves it", () => {
    const slots = chromeSlots(inputs());
    expect(
      slots.endStack(chromeState({ endStackZoomHeight: 400 })).availableHeight,
    ).toBe(400);
    expect(
      slots.endStack(
        chromeState({ endStackZoomHeight: null, endStackMaxHeight: 300 }),
      ).availableHeight,
    ).toBe(300);
    expect(slots.endStack(chromeState()).availableHeight).toBe(
      Number.POSITIVE_INFINITY,
    );
  });

  it("shows the cursor and the zoom in the readout only where the layout and the pointer allow", () => {
    const slots = chromeSlots(inputs());
    const panel = slots.bottomStart(chromeState({ layout: "panel" }));
    const sheet = slots.bottomStart(chromeState({ layout: "sheet" }));
    const touch = chromeSlots(inputs({ finePointer: false })).bottomStart(
      chromeState({ layout: "panel" }),
    );

    expect(panel).toMatchObject({ latlng: { lat: 1, lng: 2 }, showZoom: true });
    expect(sheet).toMatchObject({
      latlng: { lat: 1, lng: 2 },
      showZoom: false,
    });
    expect(touch).toMatchObject({ latlng: null, showZoom: false });
  });
});

describe("chromeSlots, for what the controller says", () => {
  it("draws no search pill without the search tool, and names the sheet from the bar's buttons", () => {
    const slots = chromeSlots(inputs({ tools: new Set(["settings"]) }));

    expect(slots.topStart).toBeUndefined();
    expect(slots.bar?.settings).toEqual({
      open: false,
      controls: "sheet-1",
      onToggle: CONTROLLER.toggleSettings,
    });
    expect(slots.endStack(chromeState()).onLocate).toBeUndefined();
  });

  it("marks the place a person chose from the search with the pin, but only on a map that has the pin", () => {
    const markPlace = vi.fn();
    const controller = { ...CONTROLLER, markPlace } as unknown as MapController;
    const result = {
      id: "ct",
      label: "Cape Town",
      centre: { lat: -33.92, lng: 18.42 },
    };

    const withTool = new Set<MapTool>(["search", "layers"]);
    const withoutTool = new Set<MapTool>(["search"]);

    chromeSlots(inputs({ controller, tools: withTool })).topStart?.onSelect(
      result,
    );
    expect(markPlace).toHaveBeenCalledExactlyOnceWith(result.centre);

    // The tool decides, not whether layer data was given.
    markPlace.mockClear();
    chromeSlots(
      inputs({ controller, tools: withTool, hasLayers: false }),
    ).topStart?.onSelect(result);
    expect(markPlace).toHaveBeenCalledOnce();

    markPlace.mockClear();
    chromeSlots(
      inputs({ controller, tools: withoutTool, hasLayers: true }),
    ).topStart?.onSelect(result);
    expect(markPlace).not.toHaveBeenCalled();
  });

  it("clears the pin when the search box is cleared, but only on a map that has the pin", () => {
    const clearPlace = vi.fn();
    const controller = {
      ...CONTROLLER,
      clearPlace,
    } as unknown as MapController;
    const result = {
      id: "ct",
      label: "Cape Town",
      centre: { lat: -33.92, lng: 18.42 },
    };

    chromeSlots(
      inputs({ controller, tools: new Set<MapTool>(["search", "layers"]) }),
    ).topStart?.onClear?.(result);
    expect(clearPlace).toHaveBeenCalledExactlyOnceWith(result.centre);

    expect(
      chromeSlots(inputs({ controller, tools: new Set<MapTool>(["search"]) }))
        .topStart?.onClear,
    ).toBeUndefined();
  });

  it("draws a bar of the tools the map names that open a panel or turn a tool on, and none when it names none", () => {
    const named = chromeSlots(
      inputs({
        tools: new Set(["layers", "directions", "draw", "settings"]),
      }),
    );
    expect(Object.keys(named.bar ?? {}).sort()).toEqual([
      "commands",
      "content",
      "directions",
      "draw",
      "focus",
      "layers",
      "settings",
    ]);
    expect(named.bar?.layers?.onToggle).toBe(CONTROLLER.toggleMapOptions);
    expect(named.bar?.directions?.onToggle).toBe(CONTROLLER.toggleDirections);
    expect(named.bar?.draw?.onToggle).toBe(CONTROLLER.toggleDraw);

    const only = chromeSlots(inputs({ tools: new Set(["draw"]) })).bar;
    expect(only?.draw).toBeDefined();
    expect(only?.layers).toBeUndefined();

    expect(
      chromeSlots(inputs({ tools: new Set(["search", "locate"]) })).bar,
    ).toBeUndefined();
  });

  it("adds the Commands button with the shortcut and the opener when the map names the tool, and a bar of only that", () => {
    const onOpenCommands = vi.fn();
    const only = chromeSlots(
      inputs({
        tools: new Set(["commands"]),
        shortcut: paletteShortcutOf("apple"),
        onOpenCommands,
      }),
    ).bar;

    expect(only?.commands).toEqual({
      keyShortcuts: "Meta+K",
      onOpen: onOpenCommands,
      inPill: false,
    });
    expect(only?.layers).toBeUndefined();

    expect(chromeSlots(inputs()).bar?.commands).toBeUndefined();
  });

  it("offers the Commands button to the search pill and, for a narrow chrome, to the bar, when the map has search and other tools", () => {
    const onOpenCommands = vi.fn();
    const slots = chromeSlots(
      inputs({
        tools: new Set(["search", "layers", "commands"]),
        shortcut: paletteShortcutOf("apple"),
        onOpenCommands,
      }),
    );

    expect(slots.topStart?.commands).toEqual({
      keyShortcuts: "Meta+K",
      onOpen: onOpenCommands,
      fallsBackToBar: true,
    });
    expect(slots.bar?.commands).toEqual({
      keyShortcuts: "Meta+K",
      onOpen: onOpenCommands,
      inPill: true,
    });
  });

  it("keeps the Commands button in the pill whatever the width when the bar has no other tool, and draws no bar", () => {
    const slots = chromeSlots(
      inputs({ tools: new Set(["search", "commands"]) }),
    );

    expect(slots.topStart?.commands).toMatchObject({ fallsBackToBar: false });
    expect(slots.bar).toBeUndefined();
  });

  it("draws the Commands button in the bar alone when the map has no search", () => {
    const slots = chromeSlots(
      inputs({ tools: new Set(["layers", "commands"]) }),
    );

    expect(slots.topStart).toBeUndefined();
    expect(slots.bar?.commands).toMatchObject({ inPill: false });
  });

  it("gives the search pill no Commands button unless the map names the tool", () => {
    expect(chromeSlots(inputs()).topStart?.commands).toBeUndefined();
  });

  it("says in the bar which panel or tool is open", () => {
    const slots = chromeSlots(
      inputs({
        tools: new Set(["layers", "directions", "draw", "settings"]),
        state: {
          ...CONTROLLER_STATE,
          mapOptionsOpen: true,
          directionsOpen: true,
          drawing: true,
          settingsOpen: true,
        } as MapControllerState,
      }),
    );

    expect(
      [
        slots.bar?.layers,
        slots.bar?.directions,
        slots.bar?.draw,
        slots.bar?.settings,
      ].map((tool) => tool?.open),
    ).toEqual([true, true, true, true]);
  });

  it("zooms through the owner's function from the buttons", () => {
    const zoomBy = vi.fn();
    const stack = chromeSlots(inputs({ zoomBy })).endStack(chromeState());

    stack.onZoomIn();
    stack.onZoomOut();

    expect(zoomBy.mock.calls).toEqual([["in"], ["out"]]);
  });

  it("starts the credits once the map has an engine", () => {
    const adapter = new FakeMapAdapter();
    const slots = chromeSlots(
      inputs({
        map: testMapContext({ adapter, view: DEFAULT_FAKE_VIEW }),
      }),
    );

    expect(slots.bottomEnd).toMatchObject({
      started: true,
      regionId: "credits-1",
    });
    expect(
      chromeSlots(inputs({ map: testMapContext({ adapter: null }) })).bottomEnd
        .started,
    ).toBe(false);
  });

  it("draws nothing in the bottom centre until a banner, a toolbar or a lookup is there", () => {
    expect(chromeSlots(inputs()).bottomCentre).toBeNull();
  });

  it("draws the banner, the lookup's status and the draw toolbar, in that order", () => {
    const slots = chromeSlots(
      inputs({
        state: {
          ...CONTROLLER_STATE,
          banner: "tile",
          drawing: true,
        },
        lookingUp: true,
      }),
    );

    expect(slots.bottomCentre?.map((use) => use.kind)).toEqual([
      "banner",
      "identify",
      "draw",
    ]);
  });

  it("keys a banner by its own key, and a toolbar or status by its kind, so a different banner starts afresh and a toolbar stays", () => {
    const slots = chromeSlots(
      inputs({
        state: {
          ...CONTROLLER_STATE,
          banner: "tile",
          drawing: true,
        },
        lookingUp: true,
      }),
    );

    const keys = (slots.bottomCentre ?? []).map(bottomCentreKey);

    const [banner, ...rest] = slots.bottomCentre ?? [];
    expect(banner?.kind === "banner" ? banner.banner.key : null).toBe(keys[0]);
    expect(rest.map((use) => use.kind)).toEqual(keys.slice(1));
    expect(new Set(keys).size).toBe(keys.length);
  });
});

describe("the key of a banner in the bottom centre", () => {
  it("differs for two different banners, so one replaces the other", () => {
    const keyOf = (banner: "tile" | "locate") => {
      const [use] =
        chromeSlots(inputs({ state: { ...CONTROLLER_STATE, banner } }))
          .bottomCentre ?? [];
      return use ? bottomCentreKey(use) : null;
    };

    expect(keyOf("tile")).toBe("tile");
    expect(keyOf("locate")).toBe("locate");
  });
});

describe("the words of the chrome's parts", () => {
  const base = {
    messages,
    label: "Map",
    basemap: FAKE_VECTOR_BASEMAP,
    engineCredits: [],
    credits: [],
    creditsLink: undefined,
    layers: [],
  };

  it("are the same objects until a word's inputs change", () => {
    const memo = createChromeWords();
    const first = memo.words(base);

    expect(memo.words({ ...base })).toEqual(first);
    expect(memo.words({ ...base }).endStack).toBe(first.endStack);
    expect(memo.words({ ...base }).key).toBe(first.key);
    expect(memo.words({ ...base }).bar).toBe(first.bar);
    expect(memo.words({ ...base, label: "Other" }).bar.landmarkName).toContain(
      "Other",
    );
    expect(memo.words({ ...base, label: "Other" }).endStack).not.toBe(
      first.endStack,
    );
    expect(memo.words({ ...base, label: "Other" }).key).toBe(first.key);
  });
});

describe("the sheet's title", () => {
  it("is named for what the sheet holds, and for the map when it has a label", () => {
    expect(sheetTitleOf("settings", messages, undefined)).toBe(
      messages.t("app.sheetTitle.settings", {}),
    );
    expect(messages.t("app.sheetTitle.settings", {})).toBe("Settings");
    expect(sheetTitleOf("directions", messages, "Town")).toBe(
      `${messages.t("app.sheetTitle.directions", {})} (Town)`,
    );
  });

  it("takes the draw tool's name for the Shapes sheet, and Layers for the panel of the Layers button", () => {
    expect(sheetTitleOf("shapes", messages, undefined)).toBe(
      messages.t("tools.draw.shapesAndExport", {}),
    );
    expect(sheetTitleOf("map-options", messages, undefined)).toBe(
      messages.t("app.sheetTitle.layers", {}),
    );
  });
});

describe("the credits a map shows", () => {
  it("are the layers', and the routing provider's too while a route is drawn", () => {
    const layers = {
      credits: [{ text: "Layer", href: "https://example.org/layer" }],
    } as never;
    const routingCredits = [
      { text: "Route", href: "https://example.org/route" },
    ];

    expect(
      creditsOf({
        directions: { result: null } as never,
        routingCredits,
        messages,
        layers,
      }),
    ).toEqual([{ text: "Layer", href: "https://example.org/layer" }]);
    expect(
      creditsOf({
        directions: { result: {} } as never,
        routingCredits,
        messages,
        layers,
      }).map((credit) => credit.text),
    ).toEqual(expect.arrayContaining(["Route", "Layer"]));
  });
});
