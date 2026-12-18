// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import type { FocusTarget, LocationFix, MapAdapter } from "@mapcairn/core";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { type ChromeSession, chromePart } from "../chrome";
import type { FocusTargets } from "../chrome/focusTargets";
import { IDENTIFY_FEEDBACK_MS } from "../layers/identifyFeedback";
import type { PrivateElementTags } from "../lit/privateElements";
import { paletteShortcutOf } from "../palette/paletteShortcut";
import {
  createMountedChrome,
  createWhenChanged,
  type MountedChromeFixed,
  type MountedChromeLive,
} from "./chromeHandle";
import { ZOOM_ANNOUNCE_DELAY_MS } from "./zoomAnnouncement";

const slotInputs = vi.hoisted(() => ({
  last: undefined as
    | {
        focus: unknown;
        zoomBy: (direction: "in" | "out") => void;
        lookingUp: boolean;
      }
    | undefined,
}));
const wordsInputs = vi.hoisted(() => ({
  last: undefined as { layers: unknown } | undefined,
}));
const sheetInputs = vi.hoisted(() => ({
  last: undefined as
    | { restoreFocus: () => void; imageCredits: string }
    | undefined,
}));

// The slots and the sheet have their own tests; here they only
// have to exist, so what the handle itself decides is seen on its own.
vi.mock("./chromeSlots", () => ({
  chromeSlots: (inputs: NonNullable<typeof slotInputs.last>) => {
    slotInputs.last = inputs;
    return {
      topStart: undefined,
      endStack: () => undefined,
      mapKey: undefined,
      bottomStart: () => undefined,
      bottomCentre: undefined,
      bottomEnd: undefined,
    };
  },
  createChromeWords: () => ({
    words: (inputs: NonNullable<typeof wordsInputs.last>) => {
      wordsInputs.last = inputs;
      return {};
    },
  }),
  creditsOf: () => [],
  sheetTitleOf: () => "",
}));
vi.mock("./sheetProps", () => ({
  mountedSheetProps: (inputs: NonNullable<typeof sheetInputs.last>) => {
    sheetInputs.last = inputs;
    return {};
  },
}));
vi.mock("../chrome", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../chrome")>()),
  chromePart: { element: "chrome", className: "chrome", configure: vi.fn() },
}));

class FakeChrome extends HTMLElement {
  box: HTMLElement | null = document.createElement("div");
  readonly focusSheetTitle = vi.fn();
  readonly flush = vi.fn();
  get backgroundBox() {
    return this.box;
  }
}

beforeAll(() => {
  customElements.define("fake-chrome", FakeChrome);
});

afterEach(() => {
  vi.useRealTimers();
  slotInputs.last = undefined;
  wordsInputs.last = undefined;
  sheetInputs.last = undefined;
  vi.mocked(chromePart.configure).mockReset();
});

function region() {
  return {
    mount: vi.fn(),
    start: vi.fn(),
    unmount: vi.fn(),
  };
}

function controller() {
  return {
    connect: vi.fn(() => vi.fn()),
    tileErrorChanged: vi.fn(),
    locateErrorChanged: vi.fn(),
    engineErrorChanged: vi.fn(),
    takeFocusReturn: vi.fn(() => null as { target: FocusTarget } | null),
    getState: vi.fn(() => ({ measuring: false })),
  };
}

function fixedOf(
  parts: ReturnType<typeof region>,
  given: ReturnType<typeof controller>,
  content: Record<string, unknown> = {},
  tools: readonly string[] = [],
): MountedChromeFixed {
  return {
    tags: { chrome: "fake-chrome" } as unknown as PrivateElementTags,
    session: {} as ChromeSession,
    region: parts,
    controller: given,
    basemaps: { resolve: () => ({ attribution: [] }) },
    mainLandmark: false,
    brand: undefined,
    content,
    onNoticeAction: vi.fn(),
    tools: new Set(tools),
    hasLayers: false,
    sheetServices: {},
    onCursorLeave: vi.fn(),
    shortcut: paletteShortcutOf("other"),
    onOpenCommands: vi.fn(),
  } as unknown as MountedChromeFixed;
}

interface LiveOptions {
  readonly adapter?: MapAdapter | null;
  readonly zoom?: number;
  readonly fix?: LocationFix | null;
  readonly error?: { kind: string } | null;
  readonly tileError?: boolean;
  readonly locateState?: string;
  readonly identifying?: boolean;
  readonly focusMap?: () => void;
  readonly onUserZoom?: (listener: () => void) => () => void;
  readonly announce?: (message: unknown) => void;
  readonly surface?: string;
  readonly pinFocusRequest?: number;
}

const NO_ZOOMS = () => () => {};

/** The layers that are on, top first, which the key follows. */
const ORDER: readonly never[] = [];

/** What the chrome reads now, with only the members the handle itself looks at. */
function liveOf(options: LiveOptions = {}): MountedChromeLive {
  const { zoom = 5, announce = vi.fn(), onUserZoom = NO_ZOOMS } = options;
  const layers = {
    identifyAt: vi.fn(),
    choose: vi.fn(),
    cancelIdentify: vi.fn(),
    identifying: options.identifying ?? false,
    layers: [],
    order: ORDER,
  };
  return {
    map: {
      adapter: options.adapter ?? null,
      view: { zoom },
      tileError: options.tileError ?? false,
      error: options.error ?? null,
      onUserZoom,
      focusMap: options.focusMap ?? vi.fn(),
      label: undefined,
    },
    text: {},
    messages: {},
    announce,
    settings: { zoomButtons: null, units: "metric" },
    preferences: { reducedMotion: false, finePointer: true, online: true },
    routingCredits: undefined,
    engineCredits: [{ text: "Sample engine" }],
    searchProvider: {},
    suggestionProvider: undefined,
    ids: {},
    direction: "ltr",
    state: {
      surface: { surface: options.surface ?? "none" },
      pinFocusRequest: options.pinFocusRequest ?? 0,
      basemapId: "x",
      sheetModal: false,
    },
    chromeState: {},
    layers,
    draw: { onMapClick: vi.fn(), discardDraft: vi.fn() },
    directions: { addStop: vi.fn() },
    locate: {
      state: options.locateState ?? "idle",
      fix: options.fix ?? null,
    },
    cursor: null,
    sheetReads: {},
  } as unknown as MountedChromeLive;
}

function adapterOf() {
  return {
    fitBounds: vi.fn(),
    zoomIn: vi.fn(),
    zoomOut: vi.fn(),
  } as unknown as MapAdapter & { fitBounds: ReturnType<typeof vi.fn> };
}

const FIX: LocationFix = {
  position: { lat: 1, lng: 2 },
  accuracyMetres: 50,
} as LocationFix;

describe("createWhenChanged", () => {
  it("runs the first time, skips while the inputs are the same, and runs again when one differs", () => {
    const when = createWhenChanged();
    const step = vi.fn();

    when.run([1, "a"], step);
    when.run([1, "a"], step);
    expect(step).toHaveBeenCalledTimes(1);

    when.run([2, "a"], step);
    expect(step).toHaveBeenCalledTimes(2);
  });

  it("cleans up the last run before the next one starts, and when it stops", () => {
    const when = createWhenChanged();
    const order: string[] = [];
    when.run([1], () => {
      order.push("run 1");
      return () => order.push("clean 1");
    });
    when.run([2], () => {
      order.push("run 2");
      return () => order.push("clean 2");
    });
    when.stop();

    expect(order).toEqual(["run 1", "clean 1", "run 2", "clean 2"]);
  });

  it("runs again after it has been stopped, and ignores a result that is not a function", () => {
    const when = createWhenChanged();
    const step = vi.fn(() => "not a cleanup");

    when.run([1], step);
    when.stop();
    when.run([1], step);

    expect(step).toHaveBeenCalledTimes(2);
  });
});

describe("createMountedChrome", () => {
  it("draws the map into the box the element holds, once, and takes it out when it goes", () => {
    const parts = region();
    const chrome = createMountedChrome(fixedOf(parts, controller()));
    const box = (chrome.element as FakeChrome).box;

    chrome.update(liveOf());
    chrome.update(liveOf());
    expect(parts.mount).toHaveBeenCalledOnce();
    expect(parts.mount).toHaveBeenCalledWith(box);

    chrome.destroy();
    expect(parts.unmount).toHaveBeenCalledOnce();
  });

  it("throws when the element has no box for the map to draw into", () => {
    const chrome = createMountedChrome(fixedOf(region(), controller()));
    (chrome.element as FakeChrome).box = null;

    expect(() => chrome.update(liveOf())).toThrow(
      "The chrome element has no box for the map to draw into.",
    );
  });

  it("starts the engine when asked, and not after it has gone", () => {
    const parts = region();
    const chrome = createMountedChrome(fixedOf(parts, controller()));

    chrome.update(liveOf());
    expect(parts.start).not.toHaveBeenCalled();
    chrome.start();
    expect(parts.start).toHaveBeenCalledOnce();

    chrome.destroy();
    chrome.start();
    expect(parts.start).toHaveBeenCalledOnce();
  });

  it("does nothing once it has gone, and goes only once", () => {
    const parts = region();
    const given = controller();
    const chrome = createMountedChrome(fixedOf(parts, given));
    chrome.update(liveOf());
    chrome.destroy();
    chrome.destroy();

    chrome.update(liveOf({ tileError: true }));

    expect(parts.unmount).toHaveBeenCalledOnce();
    expect(given.tileErrorChanged).toHaveBeenCalledTimes(1);
  });

  it("tells the controller what the map reports, each time it changes", () => {
    const given = controller();
    const chrome = createMountedChrome(fixedOf(region(), given));

    chrome.update(liveOf({ tileError: false }));
    chrome.update(liveOf({ tileError: false, locateState: "error" }));
    chrome.update(liveOf({ tileError: true, locateState: "error" }));

    expect(given.tileErrorChanged.mock.calls).toEqual([[false], [true]]);
    expect(given.locateErrorChanged.mock.calls).toEqual([[false], [true]]);
  });

  it("reports why the map cannot run when the page worded a notice", () => {
    const given = controller();
    const chrome = createMountedChrome(
      fixedOf(region(), given, { engineNotice: {} }),
    );

    chrome.update(liveOf({ error: { kind: "no-webgl" } }));

    expect(given.engineErrorChanged).toHaveBeenCalledWith("no-webgl");
  });

  it("reports no reason when the page worded no notice, or nothing failed", () => {
    const unworded = controller();
    createMountedChrome(fixedOf(region(), unworded)).update(
      liveOf({ error: { kind: "no-webgl" } }),
    );
    const fine = controller();
    createMountedChrome(fixedOf(region(), fine, { engineNotice: {} })).update(
      liveOf({ error: null }),
    );

    expect(unworded.engineErrorChanged.mock.calls).toEqual([[null]]);
    expect(fine.engineErrorChanged.mock.calls).toEqual([[null]]);
  });

  it("shows a location fix once for each new fix", () => {
    const adapter = adapterOf();
    const chrome = createMountedChrome(fixedOf(region(), controller()));

    chrome.update(liveOf({ adapter }));
    expect(adapter.fitBounds).not.toHaveBeenCalled();
    chrome.update(liveOf({ adapter, fix: FIX }));
    chrome.update(liveOf({ adapter, fix: FIX }));
    expect(adapter.fitBounds).toHaveBeenCalledTimes(1);

    chrome.update(liveOf({ adapter, fix: { ...FIX } }));
    expect(adapter.fitBounds).toHaveBeenCalledTimes(2);
  });

  it("connects the controller to the interface, and takes it back when the tools change and when it goes", () => {
    const given = controller();
    const takeBack = vi.fn();
    given.connect.mockReturnValue(takeBack);
    const chrome = createMountedChrome(fixedOf(region(), given));
    const live = liveOf();

    chrome.update(live);
    chrome.update(live);
    expect(given.connect).toHaveBeenCalledOnce();

    chrome.update({ ...live, announce: vi.fn() });
    expect(takeBack).toHaveBeenCalledOnce();
    expect(given.connect).toHaveBeenCalledTimes(2);

    chrome.destroy();
    expect(takeBack).toHaveBeenCalledTimes(2);
  });

  it("puts focus back each time the open surface changes, on the latest fallback for the map", () => {
    const given = controller();
    given.takeFocusReturn
      .mockReturnValueOnce(null)
      .mockReturnValue({ target: "layers" });
    const first = vi.fn();
    const second = vi.fn();
    const third = vi.fn();
    const chrome = createMountedChrome(fixedOf(region(), given));

    chrome.update(liveOf({ focusMap: first, surface: "none" }));
    chrome.update(liveOf({ focusMap: second, surface: "settings" }));
    chrome.update(liveOf({ focusMap: third, surface: "none" }));

    expect(second).toHaveBeenCalledOnce();
    expect(third).toHaveBeenCalledOnce();
    expect(first).not.toHaveBeenCalled();
    expect(given.takeFocusReturn).toHaveBeenCalledTimes(3);
  });

  it("puts focus back from the sheet, for the tools that draw a sheet", () => {
    const given = controller();
    const chrome = createMountedChrome(
      fixedOf(region(), given, {}, ["settings"]),
    );
    chrome.update(liveOf());
    const calls = given.takeFocusReturn.mock.calls.length;

    sheetInputs.last?.restoreFocus();

    expect(given.takeFocusReturn).toHaveBeenCalledTimes(calls + 1);
  });

  it("draws no sheet for a map with none of the tools that open one", () => {
    const chrome = createMountedChrome(fixedOf(region(), controller()));

    chrome.update(liveOf());

    expect(sheetInputs.last).toBeUndefined();
  });

  it("hands the map key the layers that are on in the order on the map, not the catalogue's", () => {
    const chrome = createMountedChrome(fixedOf(region(), controller()));

    chrome.update(liveOf());

    expect(wordsInputs.last?.layers).toBe(ORDER);
  });

  it("draws a sheet for Layers as well as for Settings", () => {
    const chrome = createMountedChrome(
      fixedOf(region(), controller(), {}, ["layers"]),
    );

    chrome.update(liveOf());

    expect(sheetInputs.last).toBeDefined();
  });

  it("puts the engine's credits in the credits of a saved image", () => {
    const chrome = createMountedChrome(
      fixedOf(region(), controller(), {}, ["layers"]),
    );

    chrome.update(liveOf());

    expect(sheetInputs.last?.imageCredits).toContain("Sample engine");
  });

  it("zooms through the adapter, and announces the zoom that follows a press", () => {
    vi.useFakeTimers();
    const adapter = adapterOf();
    const announce = vi.fn();
    const chrome = createMountedChrome(fixedOf(region(), controller()));
    chrome.update(liveOf({ adapter, announce }));

    slotInputs.last?.zoomBy("in");
    slotInputs.last?.zoomBy("out");
    chrome.update(liveOf({ adapter, announce, zoom: 8 }));
    vi.advanceTimersByTime(ZOOM_ANNOUNCE_DELAY_MS);

    expect(adapter.zoomIn).toHaveBeenCalledOnce();
    expect(adapter.zoomOut).toHaveBeenCalledOnce();
    expect(announce).toHaveBeenCalledOnce();
  });

  it("zooms nothing before the engine is there", () => {
    const chrome = createMountedChrome(fixedOf(region(), controller()));
    chrome.update(liveOf({ adapter: null }));

    expect(() => slotInputs.last?.zoomBy("in")).not.toThrow();
  });

  it("draws the looking-up line once the delay has passed, and not before", () => {
    vi.useFakeTimers();
    const chrome = createMountedChrome(fixedOf(region(), controller()));

    chrome.update(liveOf({ identifying: true }));
    expect(slotInputs.last?.lookingUp).toBe(false);
    const drawsBefore = vi.mocked(chromePart.configure).mock.calls.length;

    vi.advanceTimersByTime(IDENTIFY_FEEDBACK_MS);

    expect(vi.mocked(chromePart.configure).mock.calls.length).toBe(
      drawsBefore + 1,
    );
    expect(slotInputs.last?.lookingUp).toBe(true);
  });

  it("draws the chrome before it runs what follows, so a step finds what it drew", () => {
    const order: string[] = [];
    const given = controller();
    vi.mocked(chromePart.configure).mockImplementation(() => {
      order.push("configure");
    });
    given.connect.mockImplementation(() => {
      order.push("connect");
      return vi.fn();
    });
    const chrome = createMountedChrome(fixedOf(region(), given));

    chrome.update(liveOf());

    expect(order).toEqual(["configure", "connect"]);
  });

  it("sets and flushes the element no more once it has gone", () => {
    const chrome = createMountedChrome(fixedOf(region(), controller()));
    const element = chrome.element as FakeChrome;
    chrome.update(liveOf());
    chrome.destroy();
    element.flush.mockClear();
    vi.mocked(chromePart.configure).mockClear();

    chrome.update(liveOf({ identifying: true }));

    expect(chromePart.configure).not.toHaveBeenCalled();
    expect(element.flush).not.toHaveBeenCalled();
  });

  it("remembers a control and puts focus back on it", () => {
    const chrome = createMountedChrome(fixedOf(region(), controller()));
    const focusMap = vi.fn();
    chrome.update(liveOf({ focusMap }));
    const focus = slotInputs.last?.focus as FocusTargets;
    const opener = document.body.appendChild(document.createElement("button"));

    focus.register("layers", opener);
    focus.restore("layers");

    expect(document.activeElement).toBe(opener);
    expect(focusMap).not.toHaveBeenCalled();
    opener.remove();
  });

  it("focuses the sheet's heading when a pin is dropped, and not for the first request of none", () => {
    const chrome = createMountedChrome(fixedOf(region(), controller()));
    const element = chrome.element as FakeChrome;

    chrome.update(liveOf({ pinFocusRequest: 0 }));
    expect(element.focusSheetTitle).not.toHaveBeenCalled();
    chrome.update(liveOf({ pinFocusRequest: 1 }));
    expect(element.focusSheetTitle).toHaveBeenCalledOnce();
  });

  describe("the zoom announcement", () => {
    it("announces the settled zoom after a user zoom, and says nothing for zooms made in code", () => {
      vi.useFakeTimers();
      const announce = vi.fn();
      let zoomed = () => {};
      const chrome = createMountedChrome(fixedOf(region(), controller()));
      const live = liveOf({
        announce,
        onUserZoom: (listener) => {
          zoomed = listener;
          return () => {};
        },
      });
      chrome.update(live);

      chrome.update(liveOf({ announce, zoom: 8 }));
      vi.advanceTimersByTime(ZOOM_ANNOUNCE_DELAY_MS * 2);
      expect(announce).not.toHaveBeenCalled();

      chrome.update(live);
      zoomed();
      vi.advanceTimersByTime(ZOOM_ANNOUNCE_DELAY_MS);
      expect(announce).toHaveBeenCalledOnce();
    });

    it("stops listening and drops a waiting announcement when it goes", () => {
      vi.useFakeTimers();
      const announce = vi.fn();
      const stopListening = vi.fn();
      let zoomed = () => {};
      const chrome = createMountedChrome(fixedOf(region(), controller()));
      chrome.update(
        liveOf({
          announce,
          onUserZoom: (listener) => {
            zoomed = listener;
            return stopListening;
          },
        }),
      );
      zoomed();

      chrome.destroy();
      vi.advanceTimersByTime(ZOOM_ANNOUNCE_DELAY_MS * 2);

      expect(stopListening).toHaveBeenCalledOnce();
      expect(announce).not.toHaveBeenCalled();
    });
  });

  it("leaves no timer for the looking-up line when it goes", () => {
    vi.useFakeTimers();
    const chrome = createMountedChrome(fixedOf(region(), controller()));
    chrome.update(liveOf({ identifying: true }));
    expect(vi.getTimerCount()).toBeGreaterThan(0);

    chrome.destroy();

    expect(vi.getTimerCount()).toBe(0);
  });
});
