// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { computeDetentHeights } from "@mapcairn/core";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { SlotName } from "./chromeMeasure";
import { type ChromeSession, createChromeSession } from "./chromeSession";
import {
  mockRect,
  type ResizeObserverStub,
  stubResizeObserver,
} from "./chromeTestHarness";
import { chromeVars } from "./chromeVars";

let observers: ResizeObserverStub;
let session: ChromeSession;
let root: HTMLElement;
let detach: () => void;

/** Lays a slot out as the grid would: its box, as the measurement reads it. */
function place(
  name: SlotName,
  top: number,
  height: number,
  width = 0,
  left = 0,
): HTMLElement {
  const element = root.querySelector<HTMLElement>(`[data-chrome="${name}"]`);
  if (!element) {
    throw new Error(`No slot ${name}`);
  }
  for (const [key, value] of Object.entries({
    offsetTop: top,
    offsetHeight: height,
    offsetWidth: width,
    offsetLeft: left,
  })) {
    Object.defineProperty(element, key, { value, configurable: true });
  }
  return element;
}

/** Adds a slot to the page and gives it to the session, as the chrome's ref does. */
function addSlot(name: SlotName): void {
  const element = document.createElement("div");
  element.setAttribute("data-chrome", name);
  root.append(element);
  session.slotRef(name)(element);
}

/** Sizes the container, lays the slots out like a phone and reports a resize. */
function resize(width: number, height: number, readoutHeight = 30): void {
  mockRect(root, { left: 0, top: 0, width, height });
  place("top-start", 12, 48);
  place("end-stack", 72, 300, 48);
  place("bottom-start", height - 12 - readoutHeight, readoutHeight, 112, 12);
  place("bottom-end", height - 12 - 44, 44, 44, width - 56);
  place("bottom-center", height - 12, 0);
  observers.trigger();
}

function cssVar(name: string): string {
  return root.style.getPropertyValue(name);
}

beforeEach(() => {
  observers = stubResizeObserver();
  session = createChromeSession();
  root = document.createElement("div");
  document.body.append(root);
  for (const name of [
    "top-start",
    "end-stack",
    "bottom-start",
    "bottom-center",
    "bottom-end",
  ] as const) {
    addSlot(name);
  }
  detach = session.attach(root);
});

afterEach(() => {
  detach();
  root.remove();
  vi.unstubAllGlobals();
});

describe("a chrome session before it has measured", () => {
  it("is the narrow-screen layout with nothing measured", () => {
    expect(session.getState()).toMatchObject({
      measured: false,
      layout: "sheet",
      width: 0,
      height: 0,
      endStackMaxHeight: null,
    });
  });

  it("measures nothing and writes nothing where ResizeObserver is missing", () => {
    detach();
    vi.stubGlobal("ResizeObserver", undefined);
    detach = session.attach(root);
    mockRect(root, { left: 0, top: 0, width: 1024, height: 768 });
    session.update();
    expect(session.getState().measured).toBe(false);
    expect(cssVar(chromeVars.width)).toBe("");
  });

  it("ignores a container with no size", () => {
    mockRect(root, { left: 0, top: 0, width: 0, height: 0 });
    observers.trigger();
    expect(session.getState().measured).toBe(false);
    expect(cssVar(chromeVars.bottomEndRise)).toBe("");
  });
});

describe("a chrome session that has measured", () => {
  it("chooses the layout from the container and writes what the slots read", () => {
    resize(390, 800);
    expect(session.getState()).toMatchObject({
      measured: true,
      layout: "sheet",
      width: 390,
      height: 800,
    });
    expect(cssVar(chromeVars.width)).toBe("390px");
    expect(cssVar(chromeVars.height)).toBe("800px");
    expect(cssVar(chromeVars.topStartBottom)).toBe("60px");
    expect(cssVar(chromeVars.endStackMaxHeight)).toBe(`${744 - 12 - 72}px`);

    resize(1024, 768);
    expect(session.getState().layout).toBe("panel");
  });

  it("keeps the side panel for a short box that has room beside it, and the bottom sheet for one that has not", () => {
    resize(600, 300);
    expect(session.getState().layout).toBe("panel");

    for (const [width, height] of [
      [400, 300],
      [320, 400],
      [360, 320],
    ] as const) {
      resize(width, height);
      expect(session.getState().layout, `${width} by ${height}`).toBe("sheet");
    }
  });

  it("tells a listener only when something it reports has changed", () => {
    const listener = vi.fn();
    session.subscribe(listener);
    resize(390, 800);
    const settled = session.getState();
    expect(listener).toHaveBeenCalled();
    listener.mockClear();

    resize(390, 800);
    expect(listener).not.toHaveBeenCalled();
    expect(session.getState()).toBe(settled);
  });

  it("writes what goes with a new state only once its reader has drawn it", () => {
    resize(390, 800);
    session.subscribe(() => {});
    session.drawn(session.getState());

    // The observer settles on the panel layout: the reader draws its grid a
    // task later, so the properties that go with it wait for that.
    resize(1024, 768);
    const panel = session.getState();
    expect(panel.layout).toBe("panel");
    expect(cssVar(chromeVars.width)).toBe("390px");
    expect(cssVar(chromeVars.endStackMaxHeight)).toBe(`${744 - 12 - 72}px`);

    session.drawn(panel);
    expect(cssVar(chromeVars.width)).toBe("1024px");
    expect(cssVar(chromeVars.endStackMaxHeight)).toBe(`${712 - 12 - 72}px`);
  });

  it("waits for the newest state, not one drawn on the way", () => {
    resize(390, 800);
    session.subscribe(() => {});
    const sheet = session.getState();
    session.drawn(sheet);
    resize(1024, 768);
    session.drawn(sheet);
    expect(cssVar(chromeVars.width)).toBe("390px");
  });

  it("writes what was waiting at the next settling once its reader has gone", () => {
    resize(390, 800);
    const unsubscribe = session.subscribe(() => {});
    session.drawn(session.getState());
    resize(1024, 768);
    expect(cssVar(chromeVars.width)).toBe("390px");

    unsubscribe();
    observers.trigger();
    expect(cssVar(chromeVars.width)).toBe("1024px");
  });

  it("draws a new state when the search pill's edge moves, as a fit reads it from the state", () => {
    resize(390, 800);
    session.subscribe(() => {});
    session.drawn(session.getState());
    const state = session.getState();

    place("top-start", 12, 88);
    observers.trigger();
    const next = session.getState();
    expect(next).not.toBe(state);
    expect(next.topStartBottom).toBe(100);
    session.drawn(next);
    expect(cssVar(chromeVars.topStartBottom)).toBe("100px");
  });

  it("stops telling a listener that has unsubscribed", () => {
    const listener = vi.fn();
    const unsubscribe = session.subscribe(listener);
    unsubscribe();
    resize(390, 800);
    expect(listener).not.toHaveBeenCalled();
  });

  it("writes the popover's rise in the observer's own callback, from no listener's render", () => {
    resize(390, 800);
    expect(cssVar(chromeVars.bottomEndRise)).toBe("0px");

    // The readout is 68 px tall: it starts 24 px above the credits' slot.
    place("bottom-start", 800 - 12 - 68, 68, 112, 12);
    observers.trigger();
    expect(cssVar(chromeVars.bottomEndRise)).toBe("24px");
  });

  it("leaves the rise to the observer's callback when a surface publishes", () => {
    resize(390, 800, 68);
    expect(cssVar(chromeVars.bottomEndRise)).toBe("24px");

    // Nothing resized and no lift moves, so nothing is measured: a rise put
    // back by a settling would show here as a different value. Each
    // publication is a change, so each one settles.
    root.style.setProperty(chromeVars.bottomEndRise, "99px");
    const listener = vi.fn();
    session.subscribe(listener);
    session.publishPanelEdge(380);
    expect(listener).toHaveBeenCalled();
    expect(cssVar(chromeVars.bottomEndRise)).toBe("99px");
  });

  it("measures the rise again when a lift changes with no slot resized, and keeps the lifts for the next callback", () => {
    resize(1440, 900, 68);
    expect(cssVar(chromeVars.bottomEndRise)).toBe("24px");

    // A toolbar that reaches the end slot and not the readout lifts only the
    // end slot, which then no longer sits below the readout's top.
    place("bottom-center", 900 - 12 - 150, 150, 400, 1000);
    observers.trigger();
    expect(cssVar(chromeVars.bottomEndRaise)).toBe(`${-(150 + 12)}px`);
    expect(cssVar(chromeVars.bottomEndRise)).toBe("0px");

    // The readout grows again, through the observer alone: the rise is worked
    // out at the lifts already in force, not at none.
    place("bottom-start", 900 - 12 - 400, 400, 112, 12);
    observers.trigger();
    expect(cssVar(chromeVars.bottomEndRise)).toBe(`${400 - 44 - 162}px`);
  });

  it("lifts the bottom slots above the sheet it is told about, and hides them at full", () => {
    resize(390, 800);
    expect(cssVar(chromeVars.bottomLift)).toBe("0px");
    const heights = computeDetentHeights({
      viewportHeight: 800,
      insetBottom: 0,
    });
    session.publishSheetTop(800 - heights.half);
    session.publishSheetDetent("half");
    expect(Number.parseFloat(cssVar(chromeVars.bottomLift))).toBeLessThan(0);
    expect(session.getState().hideBottom).toBe(false);

    session.publishSheetTop(0);
    session.publishSheetDetent("full");
    expect(session.getState().hideBottom).toBe(true);
  });

  it("moves the bottom-start slot clear of the side panel it is told about, and says where it ends", () => {
    resize(1024, 768);
    session.publishPanelEdge(380);
    expect(session.getState().panelEdge).toBe(380);
    expect(Number.parseFloat(cssVar(chromeVars.bottomStartX))).toBeGreaterThan(
      0,
    );
    session.publishPanelEdge(null);
    expect(session.getState().panelEdge).toBeNull();
    expect(cssVar(chromeVars.bottomStartX)).toBe("0px");
  });

  it("measures again when the side panel moves the readout under a toolbar that did not reach it", () => {
    resize(1024, 768);
    place("bottom-center", 768 - 12 - 60, 60, 300, 300);
    observers.trigger();
    expect(cssVar(chromeVars.bottomStartRaise)).toBe("0px");

    session.publishPanelEdge(380);
    expect(cssVar(chromeVars.bottomStartRaise)).toBe(`${-(60 + 12)}px`);
  });

  it("measures again once a slot has left the page", () => {
    resize(390, 800);
    const slot = place("bottom-start", 800 - 12 - 68, 68, 112, 12);
    observers.trigger();
    expect(cssVar(chromeVars.bottomEndRise)).toBe("24px");

    session.slotRef("bottom-start")(null);
    slot.remove();
    expect(cssVar(chromeVars.bottomEndRise)).toBe("0px");
    expect(observers.isObserved(slot)).toBe(false);
  });

  it("observes a slot that appears later, and gives one ref per slot", () => {
    expect(session.slotRef("bar")).toBe(session.slotRef("bar"));
    const late = document.createElement("div");
    session.slotRef("bar")(late);
    expect(observers.isObserved(late)).toBe(true);
  });

  it("stops observing when detached", () => {
    expect(observers.active).toBeGreaterThan(0);
    detach();
    expect(observers.active).toBe(0);
    detach = session.attach(root);
  });

  it("measures after being attached, detached and attached again, with one observer", () => {
    detach();
    detach = session.attach(root);
    expect(observers.active).toBe(1);
    resize(390, 800);
    expect(session.getState().measured).toBe(true);
    expect(cssVar(chromeVars.width)).toBe("390px");
  });

  it("hides the bottom slots at the full detent with no top edge published, and shows them at the half", () => {
    resize(390, 800);
    session.publishSheetDetent("full");
    expect(session.getState().hideBottom).toBe(true);
    session.publishSheetDetent("half");
    expect(session.getState().hideBottom).toBe(false);
  });
});

describe("a chrome session with the bar", () => {
  /** The bar under the search pill (the panel layout) or along the bottom edge (the sheet layout). */
  function placeBar(top: number, height: number): void {
    addSlot("bar");
    place("bar", top, height, 296, 12);
  }

  it("moves where the top-start slot ends, for the side panel, to the bar's bottom edge in the panel layout", () => {
    root.dataset.layout = "panel";
    resize(1024, 768);
    placeBar(72, 56);
    observers.trigger();
    expect(cssVar(chromeVars.topStartBottom)).toBe("128px");
  });

  it("leaves the room beside the end stack to the search pill alone, as the bar sits in the panel's column", () => {
    root.dataset.layout = "panel";
    resize(1024, 768);
    placeBar(72, 56);
    observers.trigger();
    // The bottom row starts at 712; the pill ends at 60, not the bar's 128.
    expect(cssVar(chromeVars.bottomEndBesideRoom)).toBe(`${712 - 12 - 60}px`);
  });

  it("leaves the top-start slot's edge alone for a bar along the bottom in the sheet layout", () => {
    addSlot("bar");
    resize(390, 800);
    place("bar", 800 - 12 - 56, 56, 366, 12);
    observers.trigger();
    expect(cssVar(chromeVars.topStartBottom)).toBe("60px");
  });

  it("does not count the bar and its gap as the inset below the bottom row, so the row's rise over a toolbar is the same with or without it", () => {
    addSlot("bar");
    resize(390, 800);
    // The bar takes the bottom edge: the bottom row rests above it, a gap clear.
    const barHeight = 56;
    place("bar", 800 - 12 - barHeight, barHeight, 366, 12);
    place("bottom-start", 800 - 12 - barHeight - 12 - 30, 30, 112, 12);
    place("bottom-end", 800 - 12 - barHeight - 12 - 44, 44, 44, 334);
    place("bottom-center", 800 - 12 - barHeight - 12, 40, 200, 80);
    observers.trigger();
    // The center's height plus the 12 px inset, the same as with no bar.
    expect(cssVar(chromeVars.bottomStartRaise)).toBe("-52px");
  });
});

describe("a chrome session with a toolbar in the bottom-center slot", () => {
  it("reports where the toolbar floats, so a fit can keep clear of it", () => {
    resize(1280, 720);
    expect(session.getState().toolbarTop).toBeNull();
    place("bottom-center", 720 - 12 - 48, 48, 300, 490);
    observers.trigger();
    expect(session.getState().toolbarTop).toBe(660);
  });

  it("reports it from where the sheet lifts it, over the sheet", () => {
    resize(390, 844);
    session.publishSheetTop(422);
    session.publishSheetDetent("half");
    place("bottom-center", 844 - 12 - 48, 48, 300, 45);
    observers.trigger();
    // The slot's box ends 12 px above the bottom edge, then the sheet's half
    // detent lifts it clear of the sheet (the same lift the slot is written with).
    const lift = Number.parseFloat(cssVar(chromeVars.bottomLift));
    expect(session.getState().toolbarTop).toBe(844 - 12 - 48 + lift);
    expect(session.getState().toolbarTop).toBeLessThan(422);
  });
});

describe("a chrome session's edges for a fit", () => {
  function desktopWithBar(): void {
    root.dataset.layout = "panel";
    addSlot("bar");
    resize(1440, 900);
    place("top-start", 12, 48);
    place("bar", 72, 126, 360, 12);
    place("end-stack", 72, 300, 48);
    observers.trigger();
  }

  it("reaches under the bar while no panel is open, and only the search pill once one is", () => {
    desktopWithBar();
    expect(session.getState().topStartBottom).toBe(198);
    session.publishPanelEdge(412);
    expect(session.getState().topStartBottom).toBe(60);
  });

  it("is the search pill's edge in the sheet layout, and unmeasured before the first measurement", () => {
    expect(session.getState().topStartBottom).toBeNull();
    resize(390, 844);
    expect(session.getState().topStartBottom).toBe(60);
  });

  it("is how far the end stack reaches in from the end edge, with its inset", () => {
    expect(session.getState().endStackEdge).toBeNull();
    resize(390, 844);
    expect(session.getState().endStackEdge).toBe(48 + 12);
    place("end-stack", 72, 300, 0);
    observers.trigger();
    expect(session.getState().endStackEdge).toBeNull();
  });
});

describe("a chrome session when the bar and the bottom row meet", () => {
  function barAt(top: number, height: number): void {
    root.dataset.layout = "panel";
    addSlot("bar");
    resize(844, 390);
    place("bar", top, height, 360, 12);
    observers.trigger();
  }

  it("gives the bar way in the panel layout when the bottom row would reach it", () => {
    // The bottom row starts at 334 (the end stack's 44 px up from 390 - 12); the
    // bar ends at 323, a gap of 11 px.
    barAt(243, 80);
    expect(session.getState().barCrowded).toBe(true);
  });

  it("keeps the bar while a gap is left above the bottom row", () => {
    // The bar ends at 322, exactly one 12 px gap above the row.
    barAt(242, 80);
    expect(session.getState().barCrowded).toBe(false);
  });

  it("keeps the bar when the map key has no room beside it: the key gives way to the bar", () => {
    root.dataset.layout = "panel";
    addSlot("bar");
    addSlot("map-key");
    resize(844, 250);
    place("bar", 72, 68, 360, 12);
    place("map-key", 150, 48, 200, 12);
    observers.trigger();
    expect(session.getState()).toMatchObject({
      barCrowded: false,
      mapKeyCrowded: true,
    });
  });

  it("gives the bar way only for the bottom row, and the key then takes the room the bar had", () => {
    root.dataset.layout = "panel";
    addSlot("bar");
    addSlot("map-key");
    resize(844, 250);
    place("bar", 72, 130, 360, 12);
    place("map-key", 150, 48, 200, 12);
    observers.trigger();
    expect(session.getState().barCrowded).toBe(true);
  });

  it("keeps the bar where the map key has room beside it", () => {
    root.dataset.layout = "panel";
    addSlot("bar");
    addSlot("map-key");
    resize(844, 390);
    place("bar", 72, 68, 360, 12);
    place("map-key", 250, 48, 200, 12);
    observers.trigger();
    expect(session.getState()).toMatchObject({
      barCrowded: false,
      mapKeyCrowded: false,
    });
  });

  it("never crowds out a bar along the bottom edge in the sheet layout", () => {
    addSlot("bar");
    resize(390, 800);
    place("bar", 800 - 12 - 56, 56, 366, 12);
    observers.trigger();
    expect(session.getState().barCrowded).toBe(false);
  });
});

describe("a chrome session and the credits popover", () => {
  /** Lets the page's mutation observers report. */
  const reported = () => new Promise((resolve) => setTimeout(resolve));

  function popoverIn(slot: HTMLElement): HTMLElement {
    const popover = document.createElement("div");
    popover.setAttribute("data-chrome", "attribution-popover");
    slot.append(popover);
    return popover;
  }

  function endSlot(): HTMLElement {
    const slot = root.querySelector<HTMLElement>('[data-chrome="bottom-end"]');
    if (!slot) {
      throw new Error("No bottom-end slot");
    }
    return slot;
  }

  it("measures again when the popover moves by attribute, with no change of size", async () => {
    resize(390, 800);
    const popover = popoverIn(endSlot());
    await reported();

    // The container changes size without the observer saying so.
    mockRect(root, { left: 0, top: 0, width: 400, height: 800 });
    popover.setAttribute("data-placement", "beside");
    await reported();
    expect(cssVar(chromeVars.width)).toBe("400px");

    mockRect(root, { left: 0, top: 0, width: 410, height: 800 });
    popover.hidden = true;
    await reported();
    expect(cssVar(chromeVars.width)).toBe("410px");
  });

  it("measures again when a scroller in any slot gains or loses its cue, in the same frame", async () => {
    resize(390, 800);
    const slot = root.querySelector<HTMLElement>(
      '[data-chrome="bottom-start"]',
    );
    if (!slot) {
      throw new Error("No bottom-start slot");
    }
    const scroller = document.createElement("div");
    slot.append(scroller);
    await reported();

    // The cue takes a row of its own, so the slot changes size under the observer's depth rule: a frame late.
    mockRect(root, { left: 0, top: 0, width: 400, height: 800 });
    scroller.dataset.scrollMore = "below";
    await reported();
    expect(cssVar(chromeVars.width)).toBe("400px");
  });

  it("measures again when the search results open or go, with no change of size", async () => {
    resize(390, 800);
    const slot = root.querySelector<HTMLElement>('[data-chrome="top-start"]');
    if (!slot) {
      throw new Error("No top-start slot");
    }
    const results = document.createElement("div");
    results.setAttribute("data-chrome", "search-results");
    results.hidden = true;
    slot.append(results);
    await reported();

    // The results hang from the pill and take no room, so the slot keeps its size.
    mockRect(root, { left: 0, top: 0, width: 400, height: 800 });
    results.hidden = false;
    await reported();
    expect(cssVar(chromeVars.width)).toBe("400px");

    mockRect(root, { left: 0, top: 0, width: 410, height: 800 });
    results.append(document.createElement("div"));
    await reported();
    expect(cssVar(chromeVars.width)).toBe("410px");
  });

  it("watches a bottom-end slot that comes after it is attached", async () => {
    const lateRoot = document.createElement("div");
    document.body.append(lateRoot);
    const late = createChromeSession();
    const stop = late.attach(lateRoot);
    mockRect(lateRoot, { left: 0, top: 0, width: 390, height: 800 });
    const slot = document.createElement("div");
    late.slotRef("bottom-end")(slot);
    lateRoot.append(slot);
    const popover = popoverIn(slot);
    await reported();

    mockRect(lateRoot, { left: 0, top: 0, width: 400, height: 800 });
    popover.setAttribute("data-placement", "beside");
    await reported();
    expect(lateRoot.style.getPropertyValue(chromeVars.width)).toBe("400px");
    stop();
    lateRoot.remove();
  });

  it("stops watching the popover once detached", () => {
    const disconnect = vi.spyOn(MutationObserver.prototype, "disconnect");
    detach();
    expect(disconnect).toHaveBeenCalled();
    disconnect.mockRestore();
    detach = session.attach(root);
  });
});

describe("a chrome session while the sheet is dragged", () => {
  it("does not measure the layout again for each frame of the drag", () => {
    resize(390, 800);
    session.publishSheetDetent("half");
    const read = vi.spyOn(root, "getBoundingClientRect");
    const heights = computeDetentHeights({
      viewportHeight: 800,
      insetBottom: 0,
    });

    session.publishSheetDrag(800 - heights.half);
    const first = Number.parseFloat(cssVar(chromeVars.bottomLift));
    for (let frame = 1; frame < 10; frame += 1) {
      session.publishSheetDrag(800 - heights.half - frame * 8);
    }

    expect(read).not.toHaveBeenCalled();
    // The bottom slots still ride above the sheet, frame by frame.
    expect(Number.parseFloat(cssVar(chromeVars.bottomLift))).toBeLessThan(
      first,
    );
  });

  it("does not measure when the drag ends where it began", () => {
    resize(390, 800);
    session.publishSheetDetent("half");
    const heights = computeDetentHeights({
      viewportHeight: 800,
      insetBottom: 0,
    });
    const start = 800 - heights.half;
    session.publishSheetTop(start);
    session.publishSheetDrag(start - 40);
    const read = vi.spyOn(root, "getBoundingClientRect");

    session.publishSheetTop(start);

    expect(read).not.toHaveBeenCalled();
  });

  it("measures when the drag ends, even where it ends on the last frame's top", () => {
    resize(390, 800);
    session.publishSheetDetent("half");
    const heights = computeDetentHeights({
      viewportHeight: 800,
      insetBottom: 0,
    });
    const top = 800 - heights.half - 40;
    session.publishSheetDrag(top);
    const read = vi.spyOn(root, "getBoundingClientRect");

    session.publishSheetTop(top);

    expect(read).toHaveBeenCalled();
  });
});
