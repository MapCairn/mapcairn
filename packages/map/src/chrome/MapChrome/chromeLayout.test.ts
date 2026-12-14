// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import {
  computeBottomSlotLayout,
  computeDetentHeights,
  type SheetDetent,
} from "@mapcairn/core";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { definePrivateElements } from "../../lit/elements";
import {
  banner,
  bar,
  credits,
  drawUse,
  endStack,
  mapKey,
  readout,
  search,
  sheet,
} from "./chromeElementTestHarness";
import { type ChromePartProps, chromePart } from "./chromePart";
import { sheetFeedOf } from "./chromeSelectors";
import { type ChromeSession, createChromeSession } from "./chromeSession";
import {
  mockRect,
  type ResizeObserverStub,
  stubResizeObserver,
} from "./chromeTestHarness";
import { chromeVar, chromeVars } from "./chromeVars";
import type { MapChromeElement } from "./MapChromeElement";

const tags = definePrivateElements();

let observers: ResizeObserverStub;

beforeEach(() => {
  observers = stubResizeObserver();
  vi.stubGlobal("requestAnimationFrame", () => 0);
  vi.stubGlobal("cancelAnimationFrame", () => {});
});

afterEach(() => {
  document.body.replaceChildren();
  vi.unstubAllGlobals();
});

/** The session the chrome under test is measured by, and what it says now. */
let session: ChromeSession;
const chromeState = () => session.getState();

/** The parts a test chrome draws unless it says otherwise: every slot but the key and the sheet. */
function defaults(): Partial<ChromePartProps> {
  return {
    topStart: search,
    endStack,
    bottomStart: readout,
    bottomEnd: credits,
    bottomCentre: [drawUse],
  };
}

/** What {@link mount} returns. */
interface Stage {
  readonly element: MapChromeElement;
  /** Gives the chrome new props, as its owner does when something it reads changes. */
  set(next: Partial<ChromePartProps>): void;
  /** Draws the chrome from the session's state now. */
  redraw(): void;
  /** Whether the chrome draws again as soon as the session says its state changed. */
  follow: boolean;
  /** Takes the chrome out of the page. */
  unmount(): void;
}

/**
 * Draws the chrome element in the page over a real session, and does what the
 * session's owner does: reads its state and hands it back, with the feed the
 * sheet publishes through.
 */
function mount(given: Partial<ChromePartProps> = {}): Stage {
  session = createChromeSession();
  let props: Partial<ChromePartProps> = { ...defaults(), ...given };
  const element = document.createElement(tags.chrome) as MapChromeElement;
  document.body.append(element);
  let drawing = false;
  let again = false;
  const stage: Stage = {
    element,
    follow: true,
    set(next) {
      props = { ...props, ...next };
      stage.redraw();
    },
    redraw() {
      if (drawing) {
        again = true;
        return;
      }
      drawing = true;
      do {
        again = false;
        const state = session.getState();
        chromePart.configure(element, {
          modal: false,
          mainLandmark: true,
          ...props,
          session,
          state,
          sheet: props.sheet && {
            ...props.sheet,
            ...sheetFeedOf(session, state),
          },
        });
        element.flush();
      } while (again);
      drawing = false;
    },
    unmount() {
      unsubscribe();
      element.remove();
    },
  };
  const unsubscribe = session.subscribe(() => {
    if (stage.follow) {
      stage.redraw();
    }
  });
  stage.redraw();
  return stage;
}

function root(): HTMLElement {
  const element = document.querySelector<HTMLElement>(
    '[data-testid="map-chrome"]',
  );
  if (!element) {
    throw new Error("No chrome");
  }
  return element;
}

function slot(name: string): HTMLElement {
  const element = root().querySelector<HTMLElement>(
    `:scope > [data-chrome="${name}"]`,
  );
  if (!element) {
    throw new Error(`No slot ${name}`);
  }
  return element;
}

/** Fakes the layout box of a slot, relative to the chrome root. */
function place(name: string, top: number, height: number, width = 0) {
  const element = root().querySelector(`:scope > [data-chrome="${name}"]`);
  if (!element) {
    return;
  }
  Object.defineProperty(element, "offsetTop", {
    value: top,
    configurable: true,
  });
  Object.defineProperty(element, "offsetHeight", {
    value: height,
    configurable: true,
  });
  Object.defineProperty(element, "offsetWidth", {
    value: width,
    configurable: true,
  });
}

/** Fakes where a slot sits across the chrome, from its left edge. */
function span(name: string, left: number, width: number) {
  const element = root().querySelector(`:scope > [data-chrome="${name}"]`);
  if (!element) {
    return;
  }
  Object.defineProperty(element, "offsetLeft", {
    value: left,
    configurable: true,
  });
  Object.defineProperty(element, "offsetWidth", {
    value: width,
    configurable: true,
  });
}

/** Reports a resize. */
function triggerObservers() {
  observers.trigger();
}

/** Sizes the container, lays the slots out like a phone and reports a resize. */
function resize(width: number, height: number, readoutHeight = 30) {
  mockRect(root(), { left: 0, top: 0, width, height });
  place("top-start", 12, 48);
  place("end-stack", 72, 300, 48);
  place("bottom-start", height - 12 - readoutHeight, readoutHeight);
  place("bottom-end", height - 12 - 44, 44);
  place("bottom-centre", height - 12, 0);
  triggerObservers();
}

function cssVar(name: string): string {
  return root().style.getPropertyValue(name);
}

const crowded = (name: string) => slot(name).getAttribute("data-crowded");
const isInert = (name: string) => slot(name).hasAttribute("inert");

describe("the chrome with nothing in its slots", () => {
  it("leaves empty slots out, and the slots' edges fall back to the insets", () => {
    mount({
      topStart: undefined,
      endStack: undefined,
      bottomStart: undefined,
      bottomEnd: undefined,
      bottomCentre: undefined,
    });
    expect(root().querySelectorAll(":scope > [data-chrome]")).toHaveLength(0);
    expect(root().querySelector("main")).not.toBeNull();

    mockRect(root(), { left: 0, top: 0, width: 390, height: 800 });
    triggerObservers();
    expect(cssVar(chromeVars.topStartBottom)).toBe("12px");
    expect(cssVar(chromeVars.endStackMaxHeight)).toBe(`${788 - 12 - 12}px`);
    expect(cssVar(chromeVars.bottomLift)).toBe("0px");
  });
});

describe("the chrome's layout", () => {
  it("measures its container and chooses the layout", () => {
    mount();
    expect(chromeState().layout).toBe("sheet");

    resize(390, 800);
    expect(chromeState().width).toBe(390);
    expect(chromeState().height).toBe(800);
    expect(chromeState().layout).toBe("sheet");
    expect(root().dataset.layout).toBe("sheet");
    expect(cssVar(chromeVars.width)).toBe("390px");

    resize(1024, 768);
    expect(chromeState().layout).toBe("panel");
    expect(root().dataset.layout).toBe("panel");

    resize(700, 420);
    expect(chromeState().layout).toBe("panel");
  });

  it("publishes where the top-start slot ends, for the side panel", () => {
    mount();
    resize(1024, 768);
    expect(cssVar(chromeVars.topStartBottom)).toBe("60px");
  });

  it("caps the end stack above the bottom row and tells the stack", () => {
    mount();
    resize(390, 800);
    // Bottom row starts at 800 - 12 - 44 = 744; minus the 12 px gap, minus
    // the stack's top at 72.
    expect(chromeState().endStackMaxHeight).toBe(744 - 12 - 72);
    expect(cssVar(chromeVars.endStackMaxHeight)).toBe(`${744 - 12 - 72}px`);
    // Room for the credits popover: from the stack's bottom (372) to the
    // bottom-end slot's top, less the gap.
    expect(cssVar(chromeVars.bottomEndRoom)).toBe(`${744 - 12 - 372}px`);
  });

  it("keeps the credits popover above the whole bottom row, whichever slot is tallest", () => {
    mount();
    resize(390, 800);
    // The credits slot is the tallest: nothing to rise over.
    expect(cssVar(chromeVars.bottomEndRise)).toBe("0px");

    // A readout 68 px tall starts at 800 - 12 - 68 = 720, 24 px above the
    // credits slot's top (744): the popover rises that far and has that much
    // less room.
    resize(390, 800, 68);
    expect(cssVar(chromeVars.bottomEndRise)).toBe("24px");
    expect(cssVar(chromeVars.bottomEndRoom)).toBe(`${720 - 12 - 372}px`);
    expect(cssVar(chromeVars.bottomEndBesideRoom)).toBe(`${720 - 12 - 60}px`);
  });

  it("writes the popover's rise in the observer's own callback, before the chrome has drawn again", () => {
    const stage = mount();
    resize(390, 800);
    expect(cssVar(chromeVars.bottomEndRise)).toBe("0px");

    // The readout grows as the cursor coordinates appear. The callback runs
    // before the chrome draws what it reports, so the rise must already be on
    // the root: the popover is never painted at the old rise beside the new
    // readout.
    stage.follow = false;
    place("bottom-start", 800 - 12 - 68, 68);
    observers.trigger();
    expect(cssVar(chromeVars.bottomEndRise)).toBe("24px");

    stage.redraw();
    expect(cssVar(chromeVars.bottomEndRise)).toBe("24px");
  });

  it("measures the rise again when a lift changes with no slot resized, and keeps the lifts for the next observer callback", () => {
    mount();
    resize(1440, 900, 68);
    span("bottom-start", 12, 112);
    span("bottom-end", 1384, 44);
    // The readout starts 24 px above the credits' slot.
    expect(cssVar(chromeVars.bottomEndRise)).toBe("24px");

    // A toolbar that reaches the end slot and not the readout lifts only the
    // end slot, which then no longer sits below the readout's top.
    place("bottom-centre", 900 - 12 - 150, 150, 400);
    span("bottom-centre", 1000, 400);
    triggerObservers();
    expect(cssVar(chromeVars.bottomEndRaise)).toBe(`${-(150 + 12)}px`);
    expect(cssVar(chromeVars.bottomEndRise)).toBe("0px");

    // The readout grows again, through the observer alone: the rise is worked
    // out at the lifts already in force, not at none.
    place("bottom-start", 900 - 12 - 400, 400);
    triggerObservers();
    expect(cssVar(chromeVars.bottomEndRise)).toBe(`${400 - 44 - 162}px`);
  });

  it("keeps the rise and measures the rooms from the lifted row while the sheet lifts it", () => {
    mount();
    resize(390, 800, 68);
    const heights = computeDetentHeights({
      viewportHeight: 800,
      insetBottom: 0,
    });
    const top = 800 - heights.half;
    session.publishSheetTop(top);
    session.publishSheetDetent("half");
    const { bottomEndTranslateY: lift } = computeBottomSlotLayout({
      layout: "sheet",
      viewportWidth: 390,
      viewportHeight: 800,
      sheetTopEdge: top,
      sheetDetent: "half",
      panelRightEdge: null,
      measureToolbarTop: null,
      inset: 12,
    });
    expect(lift).toBeLessThan(0);
    // The lift moves the whole row, so the readout still reaches 24 px above
    // the credits slot, and the rooms start from the lifted row's top (720).
    expect(cssVar(chromeVars.bottomEndRise)).toBe("24px");
    expect(cssVar(chromeVars.bottomEndRoom)).toBe(
      `${Math.max(0, 720 + lift - 12 - 372)}px`,
    );
    expect(cssVar(chromeVars.bottomEndBesideRoom)).toBe(
      `${Math.max(0, 720 + lift - 12 - 60)}px`,
    );
  });

  it("has no rise without a bottom-start slot", () => {
    mount({ bottomStart: undefined });
    resize(390, 800, 68);
    expect(cssVar(chromeVars.bottomEndRise)).toBe("0px");
    expect(cssVar(chromeVars.bottomEndRoom)).toBe(`${744 - 12 - 372}px`);
  });

  it("publishes the room beside the end stack, for credits that do not fit above", () => {
    mount();
    // A short landscape phone: the end stack (72 to 372) reaches past the
    // bottom-end slot's top (390 - 12 - 44 = 334), so there is no room above.
    resize(844, 390);
    expect(cssVar(chromeVars.bottomEndRoom)).toBe("0px");
    // Beside the stack the credits may rise to the gap below the search row
    // (12 + 48 = 60).
    expect(cssVar(chromeVars.bottomEndBesideRoom)).toBe(`${334 - 12 - 60}px`);
    expect(cssVar(chromeVars.endStackWidth)).toBe("48px");
  });

  it("publishes the room beside the end stack under the bar too, for a popover that reaches over it", () => {
    mount({ bar });
    resize(844, 390);
    expect(root().dataset.layout).toBe("panel");
    // The bar sits under the search pill, 72 to 136: credits that share width
    // with it may rise only to a gap below it.
    place("bar", 72, 64);
    triggerObservers();
    expect(cssVar(chromeVars.bottomEndBesideRoom)).toBe(`${334 - 12 - 60}px`);
    expect(cssVar(chromeVars.bottomEndBesideBarRoom)).toBe(
      `${334 - 12 - 136}px`,
    );
  });

  it("publishes the same room under the bar as beside the end stack while the bar gives way to the bottom row", () => {
    mount({ bar });
    resize(844, 390);
    // A bar reaching down to the bottom row (it starts at 334, a gap above the
    // row's 346) has to give way, so the credits need not stop below it.
    place("bar", 72, 260);
    triggerObservers();
    expect(chromeState().barCrowded).toBe(true);
    expect(cssVar(chromeVars.bottomEndBesideBarRoom)).toBe(
      `${334 - 12 - 60}px`,
    );
    expect(cssVar(chromeVars.bottomEndBesideBarRoom)).toBe(
      cssVar(chromeVars.bottomEndBesideRoom),
    );
  });

  it("publishes the same room under the bar as beside the end stack where there is no bar", () => {
    mount();
    resize(844, 390);
    expect(cssVar(chromeVars.bottomEndBesideBarRoom)).toBe(
      cssVar(chromeVars.bottomEndBesideRoom),
    );
  });

  describe("the end stack under a half-height sheet", () => {
    const CONTROL_REM = 3;

    /** Opens a sheet at the detent on a 320 by 568 screen, at the root's text size. */
    function openSheet(detent: SheetDetent, rootFontSize: string) {
      document.documentElement.style.fontSize = rootFontSize;
      resize(320, 568);
      // At large text the search pill is taller, so the stack starts lower.
      place("end-stack", 156, 300, 96);
      triggerObservers();
      const heights = computeDetentHeights({
        viewportHeight: 568,
        insetBottom: 0,
      });
      session.publishSheetTop(568 - heights[detent]);
      session.publishSheetDetent(detent);
    }

    afterEach(() => {
      document.documentElement.style.removeProperty("font-size");
    });

    it("gives way when the room it has is less than one control, and keeps its box", () => {
      mount();
      openSheet("half", "32px");
      expect(chromeState().endStackMaxHeight).toBeLessThan(CONTROL_REM * 32);
      expect(crowded("end-stack")).toBe("true");
      expect(isInert("end-stack")).toBe(true);
      expect(chromeState().endStackMaxHeight).toBe(
        Number.parseFloat(cssVar(chromeVars.endStackMaxHeight)),
      );
    });

    it("returns when the sheet closes", () => {
      mount();
      openSheet("half", "32px");
      session.publishSheetTop(null);
      session.publishSheetDetent(null);
      expect(crowded("end-stack")).toBe("false");
      expect(isInert("end-stack")).toBe(false);
    });

    it("stays when the room holds one control, as at the default text size", () => {
      mount();
      openSheet("half", "16px");
      expect(chromeState().endStackMaxHeight).toBeGreaterThanOrEqual(
        CONTROL_REM * 16,
      );
      expect(crowded("end-stack")).toBe("false");
    });

    it("stays in the panel layout, where the sheet is a side panel and lifts nothing", () => {
      mount();
      document.documentElement.style.fontSize = "32px";
      resize(844, 300);
      place("end-stack", 156, 300, 96);
      triggerObservers();
      session.publishSheetDetent("half");
      expect(chromeState().layout).toBe("panel");
      expect(chromeState().endStackMaxHeight).toBeLessThan(CONTROL_REM * 32);
      expect(crowded("end-stack")).toBe("false");
    });

    it("stays, scrolling, where no sheet is the cause", () => {
      mount();
      document.documentElement.style.fontSize = "32px";
      resize(320, 300);
      place("end-stack", 156, 300, 96);
      triggerObservers();
      expect(chromeState().endStackMaxHeight).toBeLessThan(CONTROL_REM * 32);
      expect(crowded("end-stack")).toBe("false");
    });
  });

  describe("the end stack above a toolbar in a short box", () => {
    /** One control, in px, at the default text size: 3 rem of 16 px. */
    const ONE_CONTROL_PX = 3 * 16;

    /** Draws a toolbar of the given height across a 320 by 300 box. */
    function toolbarOver(toolbarHeight: number) {
      resize(320, 300);
      span("bottom-start", 12, 112);
      span("bottom-end", 264, 44);
      place("bottom-centre", 300 - 12 - toolbarHeight, toolbarHeight, 296);
      span("bottom-centre", 12, 296);
      triggerObservers();
    }

    it("gives way when the toolbar leaves it less room than one control, and keeps its box", () => {
      mount();
      toolbarOver(150);
      expect(chromeState().endStackMaxHeight).toBeLessThan(ONE_CONTROL_PX);
      expect(crowded("end-stack")).toBe("true");
      expect(isInert("end-stack")).toBe(true);
    });

    it("stays when the toolbar leaves room for one control", () => {
      mount();
      toolbarOver(88);
      expect(chromeState().endStackMaxHeight).toBeGreaterThanOrEqual(
        ONE_CONTROL_PX,
      );
      expect(crowded("end-stack")).toBe("false");
    });

    it("returns when the toolbar closes", () => {
      mount();
      toolbarOver(150);
      place("bottom-centre", 300 - 12, 0);
      triggerObservers();
      expect(crowded("end-stack")).toBe("false");
    });
  });

  it("lifts the bottom slots above the sheet and hides them at full", () => {
    mount();
    resize(390, 800);
    expect(cssVar(chromeVars.bottomLift)).toBe("0px");
    const heights = computeDetentHeights({
      viewportHeight: 800,
      insetBottom: 0,
    });
    const top = 800 - heights.half;
    session.publishSheetTop(top);
    session.publishSheetDetent("half");
    const expected = computeBottomSlotLayout({
      layout: "sheet",
      viewportWidth: 390,
      viewportHeight: 800,
      sheetTopEdge: top,
      sheetDetent: "half",
      panelRightEdge: null,
      measureToolbarTop: null,
      inset: 12,
    });
    expect(cssVar(chromeVars.bottomLift)).toBe(
      `${expected.bottomEndTranslateY}px`,
    );
    expect(root().dataset.hideBottom).toBe("false");
    // The end stack now stops above the lifted bottom row.
    expect(chromeState().endStackMaxHeight).toBe(
      744 + expected.bottomEndTranslateY - 12 - 72,
    );

    session.publishSheetTop(12);
    session.publishSheetDetent("full" satisfies SheetDetent);
    expect(root().dataset.hideBottom).toBe("true");

    session.publishSheetTop(null);
    session.publishSheetDetent(null);
    expect(cssVar(chromeVars.bottomLift)).toBe("0px");
    expect(root().dataset.hideBottom).toBe("false");
  });

  it("raises the start and end slots above the bottom-centre slot by its own height, in the observer's callback, and not the slot itself", () => {
    mount();
    resize(390, 800);
    expect(cssVar(chromeVars.bottomStartRaise)).toBe("0px");
    // The slot's own height and the gap the row keeps to the bottom edge.
    place("bottom-centre", 800 - 12 - 88, 88);
    triggerObservers();
    expect(cssVar(chromeVars.bottomStartRaise)).toBe(`${-(88 + 12)}px`);
    // The sheet's lift is a separate variable, so the slots slide with the
    // sheet and not with the toolbar.
    expect(cssVar(chromeVars.bottomLift)).toBe("0px");
    place("bottom-centre", 800 - 12, 0);
    triggerObservers();
    expect(cssVar(chromeVars.bottomStartRaise)).toBe("0px");
  });

  describe("a slot the bottom-centre slot shares no width with", () => {
    /** Lays out a desktop-sized row: readout at the start, credits at the end. */
    function desktopRow(centre: { left: number; width: number }) {
      mount();
      resize(1440, 900);
      span("bottom-start", 12, 112);
      span("bottom-end", 1384, 44);
      place("bottom-centre", 900 - 12 - 150, 150, centre.width);
      span("bottom-centre", centre.left, centre.width);
      triggerObservers();
    }

    it("holds still while a centred toolbar is nowhere near it", () => {
      desktopRow({ left: 529, width: 382 });
      expect(cssVar(chromeVars.bottomStartRaise)).toBe("0px");
      expect(cssVar(chromeVars.bottomEndRaise)).toBe("0px");
      // Nothing is lifted, so the end stack keeps the room it had without the toolbar.
      expect(chromeState().endStackMaxHeight).toBe(900 - 72 - (44 + 12) - 12);
    });

    it("rises over a toolbar that spans its width, by the toolbar's height and the gap", () => {
      desktopRow({ left: 12, width: 1416 });
      expect(cssVar(chromeVars.bottomStartRaise)).toBe(`${-(150 + 12)}px`);
      expect(cssVar(chromeVars.bottomEndRaise)).toBe(`${-(150 + 12)}px`);
    });

    it("rises only the end slot for a toolbar that reaches the end and not the start", () => {
      desktopRow({ left: 1000, width: 400 });
      expect(cssVar(chromeVars.bottomStartRaise)).toBe("0px");
      expect(cssVar(chromeVars.bottomEndRaise)).toBe(`${-(150 + 12)}px`);
    });

    it("rises the map key alone for a toolbar that reaches the wider key and not the readout", () => {
      mount({ mapKey });
      resize(1440, 900);
      span("bottom-start", 12, 112);
      span("bottom-end", 1384, 44);
      place("map-key", 600, 100);
      span("map-key", 12, 154);
      place("bottom-centre", 900 - 12 - 150, 150, 300);
      span("bottom-centre", 177, 300);
      triggerObservers();
      expect(cssVar(chromeVars.bottomStartRaise)).toBe("0px");
      expect(cssVar(chromeVars.bottomEndRaise)).toBe("0px");
      // The key stops a gap above the toolbar's top, from a gap above the row's top.
      expect(cssVar(chromeVars.mapKeyRaise)).toBe(
        `${900 - 12 - 150 - (900 - 12 - 44)}px`,
      );
    });

    it("rises the map key by the toolbar's height as laid out, not as rounded to a pixel", () => {
      mount({ mapKey });
      resize(1440, 900);
      span("bottom-start", 12, 112);
      span("bottom-end", 1384, 44);
      place("map-key", 600, 100);
      span("map-key", 12, 154);
      place("bottom-centre", 900 - 12 - 150, 150, 300);
      span("bottom-centre", 177, 300);
      // The toolbar is 150.4 px high, which `offsetHeight` reports as 150.
      mockRect(slot("bottom-centre"), {
        left: 177,
        top: 900 - 12 - 150.4,
        width: 300,
        height: 150.4,
      });
      triggerObservers();
      expect(Number.parseFloat(cssVar(chromeVars.mapKeyRaise))).toBeCloseTo(
        900 - 12 - 150.4 - (900 - 12 - 44),
        5,
      );
    });

    it("gives the end stack whole pixels of height when the toolbar's height is a fraction", () => {
      mount({ mapKey });
      resize(390, 844);
      span("bottom-start", 12, 112);
      span("bottom-end", 334, 44);
      place("bottom-centre", 844 - 12 - 150, 150, 366);
      span("bottom-centre", 12, 366);
      mockRect(slot("bottom-centre"), {
        left: 12,
        top: 844 - 12 - 150.4,
        width: 366,
        height: 150.4,
      });
      triggerObservers();
      // The row's tops are the end slot's 788, lifted over the toolbar by its
      // exact height and the 12 px it rests above the edge: 625.6. The stack
      // keeps the screen less its own top, the room under the lifted row and
      // its inset: 541.6, which is rounded down to 541 and not up to 542.
      const liftedRowTop = 844 - 12 - 44 - (150.4 + 12);
      const room = 844 - 72 - (844 - liftedRowTop) - 12;
      expect(room).toBeCloseTo(541.6, 5);
      expect(cssVar(chromeVars.endStackMaxHeight)).toBe(
        `${Math.floor(room)}px`,
      );
      expect(cssVar(chromeVars.endStackMaxHeight)).toBe("541px");
    });

    it.each(["bottom-start", "bottom-end"] as const)(
      "reads the height of %s as laid out, not rounded, for the top of the bottom row",
      (name) => {
        const other = name === "bottom-start" ? "bottom-end" : "bottom-start";
        mount({ mapKey });
        resize(1440, 900);
        span("bottom-start", 12, 112);
        span("bottom-end", 1384, 44);
        place("map-key", 600, 100);
        span("map-key", 12, 154);
        place("bottom-centre", 900 - 12 - 150, 150, 300);
        span("bottom-centre", 177, 300);
        // The taller slot is 60.4 px high, which `offsetHeight` reports as 60,
        // and the other is shorter, so the row's top is the taller one's.
        place(name, 900 - 12 - 60, 60);
        place(other, 900 - 12 - 30, 30);
        mockRect(slot(name), {
          left: 0,
          top: 900 - 12 - 60.4,
          width: 100,
          height: 60.4,
        });
        triggerObservers();
        // The key stops a gap above the toolbar, from a gap above the row's
        // top, which is the taller slot's layout top.
        expect(Number.parseFloat(cssVar(chromeVars.mapKeyRaise))).toBeCloseTo(
          900 - 12 - 150 - (900 - 12 - 60.4),
          5,
        );
      },
    );

    it("holds the map key still when the toolbar is clear of it", () => {
      mount({ mapKey });
      resize(1440, 900);
      span("bottom-start", 12, 112);
      place("map-key", 600, 100);
      span("map-key", 12, 154);
      place("bottom-centre", 900 - 12 - 150, 150, 300);
      span("bottom-centre", 529, 300);
      triggerObservers();
      expect(cssVar(chromeVars.mapKeyRaise)).toBe("0px");
    });

    describe("the open credits popover", () => {
      const popoverIn = () => {
        const element = slot("bottom-end").querySelector<HTMLElement>(
          '[data-chrome="attribution-popover"]',
        );
        if (!element) {
          throw new Error("No popover");
        }
        return element;
      };

      /** A desktop row with the credits popover drawn at `popover`, or closed. */
      function withPopover(
        popover: { left: number; width: number } | null,
        readoutBox?: { top: number; height: number },
        readoutLeft = 500,
      ) {
        mount();
        resize(1440, 900);
        if (readoutBox) {
          place("bottom-start", readoutBox.top, readoutBox.height);
          // The credits watch the readout's box, and say whether the popover
          // clears it: a readout that reaches under the popover does not.
          mockRect(slot("bottom-start"), {
            left: readoutLeft,
            top: readoutBox.top,
            width: 200,
            height: readoutBox.height,
          });
        }
        span("bottom-start", 12, 112);
        span("bottom-end", 1384, 44);
        place("bottom-centre", 900 - 12 - 150, 150, 465);
        span("bottom-centre", 177, 465);
        const element = popoverIn();
        element.hidden = popover === null;
        delete element.dataset.readoutClear;
        if (popover) {
          mockRect(element, { ...popover, top: 600, height: 120 });
        }
        triggerObservers();
      }

      it("rises over a toolbar it shares width with, though its button does not, in the observer's callback", () => {
        // The toolbar spans 177 to 642; the popover starts at 590. The credits
        // rest at 844 and the toolbar's top is at 738.
        withPopover({ left: 590, width: 218 });
        expect(cssVar(chromeVars.bottomEndRaise)).toBe("0px");
        expect(cssVar(chromeVars.popoverCentreRise)).toBe(
          `${844 - (900 - 12 - 150)}px`,
        );
      });

      it("takes the rise its transform already gives it over a taller readout off the extra rise, unless it clears the readout", () => {
        // The readout is 44 px taller than the credits' slot, so the popover's
        // transform already rises 44 px; the toolbar's top is 106 px above the credits.
        withPopover({ left: 590, width: 218 }, { top: 800, height: 88 });
        expect(cssVar(chromeVars.bottomEndRise)).toBe("44px");
        expect(cssVar(chromeVars.popoverCentreRise)).toBe(`${106 - 44}px`);
      });

      it("takes none off it when the popover clears the readout and so has no transform rise", () => {
        withPopover({ left: 590, width: 218 }, { top: 800, height: 88 }, 12);
        expect(cssVar(chromeVars.popoverCentreRise)).toBe("106px");
      });

      it("does not rise over a toolbar it shares no width with", () => {
        withPopover({ left: 1100, width: 218 });
        expect(cssVar(chromeVars.popoverCentreRise)).toBe("0px");
      });

      it("does not rise while it is closed", () => {
        withPopover(null);
        expect(cssVar(chromeVars.popoverCentreRise)).toBe("0px");
      });

      it("measures again when it opens or moves beside the end stack, which resize nothing", async () => {
        withPopover({ left: 1100, width: 218 });
        const element = popoverIn();
        mockRect(element, { left: 590, top: 600, width: 218, height: 120 });
        element.dataset.placement = "beside";
        await vi.waitFor(() => {
          expect(cssVar(chromeVars.popoverCentreRise)).toBe("106px");
        });
      });
    });

    it.each([
      { short: 11, lifts: true },
      { short: 12, lifts: false },
      { short: 13, lifts: false },
    ])(
      "a toolbar that ends $short px short of the credits, without touching them, lifts them: $lifts",
      ({ short, lifts }) => {
        desktopRow({ left: 1384 - short - 100, width: 100 });
        expect(cssVar(chromeVars.bottomEndRaise)).toBe(
          lifts ? `${-(150 + 12)}px` : "0px",
        );
      },
    );

    describe("right to left", () => {
      /** A tablet row on a mirrored page, the readout at the right, with the side panel open. */
      function mirroredRow(centre: { left: number; width: number }) {
        mount();
        root().style.direction = "rtl";
        resize(1024, 768);
        span("bottom-start", 900, 112);
        span("bottom-end", 12, 44);
        place("bottom-centre", 768 - 12 - 150, 150, centre.width);
        span("bottom-centre", centre.left, centre.width);
        triggerObservers();
        // The panel at the right asks 372 px of the readout and half of that of
        // the toolbar, both towards the left.
        session.publishPanelEdge(372);
      }

      it("lifts the readout when the mirrored shift brings the toolbar over it", () => {
        // The readout is then at 528 to 640 and the toolbar at 414 to 544.
        mirroredRow({ left: 600, width: 130 });
        expect(cssVar(chromeVars.bottomStartRaise)).toBe(`${-(150 + 12)}px`);
      });

      it("leaves the readout where it rests when the mirrored shift keeps the toolbar clear", () => {
        // The readout is then at 528 to 640 and the toolbar at 314 to 414.
        mirroredRow({ left: 500, width: 100 });
        expect(cssVar(chromeVars.bottomStartRaise)).toBe("0px");
      });
    });

    it("measures again when the side panel moves the readout under a toolbar that did not reach it", () => {
      mount();
      resize(1024, 768);
      span("bottom-start", 12, 112);
      span("bottom-end", 968, 44);
      place("bottom-centre", 768 - 12 - 150, 150, 200);
      span("bottom-centre", 200, 200);
      triggerObservers();
      expect(cssVar(chromeVars.bottomStartRaise)).toBe("0px");
      // The panel asks the readout to move 372 px along, and the toolbar half of that.
      session.publishPanelEdge(372);
      expect(cssVar(chromeVars.bottomStartRaise)).toBe(`${-(150 + 12)}px`);
      expect(cssVar(chromeVars.bottomEndRaise)).toBe("0px");
    });
  });

  it("treats anything shown in bottom-centre as an obstruction for the room it leaves", () => {
    mount();
    resize(390, 800);
    place("bottom-centre", 800 - 12 - 40, 40);
    triggerObservers();
    expect(cssVar(chromeVars.bottomStartRaise)).toBe(`${-(40 + 12)}px`);
    // The end stack stops a gap above the raised row.
    expect(chromeState().endStackMaxHeight).toBe(744 - 52 - 12 - 72);
  });

  describe("the height the zoom group is judged by", () => {
    /** Fakes where a child of the bottom-centre slot sits in the slot. */
    function placeChild(child: Element, top: number, height: number) {
      Object.defineProperty(child, "offsetTop", {
        value: top,
        configurable: true,
      });
      Object.defineProperty(child, "offsetHeight", {
        value: height,
        configurable: true,
      });
    }

    /** The private element drawn in the bottom centre at `index`, which adds no box of its own. */
    function leaf(index: number): HTMLElement {
      const host = slot("bottom-centre").children[index] as HTMLElement;
      host.style.display = "contents";
      return host;
    }

    /** The box a leaf draws, which is what sits in the slot. */
    function drawnBy(host: HTMLElement): HTMLElement {
      const drawn = host.firstElementChild;
      if (!(drawn instanceof HTMLElement)) {
        throw new Error("Nothing drawn");
      }
      return drawn;
    }

    /** A status message (40 px, then an 8 px gap) above a toolbar (100 px), the slot 148 px tall. */
    function mountStatusAboveToolbar() {
      mount({ bottomCentre: [banner("tile", "message"), drawUse] });
      resize(390, 800);
      place("bottom-centre", 800 - 12 - 148, 148);
      placeChild(leaf(0), 0, 0);
      placeChild(drawnBy(leaf(0)), 0, 40);
      placeChild(leaf(1), 0, 0);
      placeChild(drawnBy(leaf(1)), 48, 100);
      triggerObservers();
    }

    it("leaves a status message out, so a message never shortens it", () => {
      mountStatusAboveToolbar();
      // The stack itself stops a gap above the row, which the whole slot lifts.
      expect(chromeState().endStackMaxHeight).toBe(744 - (148 + 12) - 12 - 72);
      // Without the message and its gap the slot is 100 px tall.
      expect(chromeState().endStackZoomHeight).toBe(744 - (100 + 12) - 12 - 72);
    });

    it("is not made to give way by a status message that lifts the row, so focus is not lost to it", () => {
      mount({ bottomCentre: [banner("tile", "message"), drawUse] });
      resize(320, 300);
      span("bottom-start", 12, 112);
      span("bottom-end", 264, 44);
      place("bottom-centre", 300 - 12 - 148, 148, 296);
      span("bottom-centre", 12, 296);
      placeChild(leaf(0), 0, 0);
      placeChild(drawnBy(leaf(0)), 0, 40);
      placeChild(leaf(1), 0, 0);
      placeChild(drawnBy(leaf(1)), 48, 100);
      triggerObservers();
      // With the message the room is under one control; without it, it holds one.
      expect(chromeState().endStackMaxHeight).toBeLessThan(3 * 16);
      expect(chromeState().endStackZoomHeight).toBeGreaterThanOrEqual(3 * 16);
      expect(crowded("end-stack")).toBe("false");
      expect(isInert("end-stack")).toBe(false);
    });

    it("is not made to give way by a status message alone", () => {
      mount({ bottomCentre: [banner("tile", "message")] });
      resize(320, 300);
      span("bottom-start", 12, 112);
      span("bottom-end", 264, 44);
      place("bottom-centre", 300 - 12 - 200, 200, 296);
      span("bottom-centre", 12, 296);
      placeChild(leaf(0), 0, 0);
      placeChild(drawnBy(leaf(0)), 0, 200);
      triggerObservers();
      expect(chromeState().endStackMaxHeight).toBeLessThan(3 * 16);
      expect(crowded("end-stack")).toBe("false");
    });

    it("reads through elements that add no box when one is inside another", () => {
      mount({ bottomCentre: [banner("tile", "message"), drawUse] });
      resize(390, 800);
      place("bottom-centre", 800 - 12 - 148, 148);
      placeChild(leaf(0), 0, 0);
      placeChild(drawnBy(leaf(0)), 0, 40);
      const host = leaf(1);
      const inner = document.createElement("div");
      inner.style.display = "contents";
      inner.append(...host.childNodes);
      host.append(inner);
      placeChild(host, 0, 0);
      placeChild(inner, 0, 0);
      placeChild(drawnBy(inner), 48, 100);
      triggerObservers();
      expect(chromeState().endStackZoomHeight).toBe(744 - (100 + 12) - 12 - 72);
    });

    it("falls back to the element's own place when one that adds no box has drawn nothing yet", () => {
      mount({ bottomCentre: [banner("tile", "message"), drawUse] });
      resize(390, 800);
      place("bottom-centre", 800 - 12 - 48, 48);
      placeChild(leaf(0), 0, 0);
      placeChild(drawnBy(leaf(0)), 0, 40);
      const host = leaf(1);
      host.replaceChildren();
      placeChild(host, 48, 0);
      triggerObservers();
      // The message and its gap (48 px, to where the empty host starts) are
      // taken out of the slot's height, not 0 px as a host's own offset says.
      expect(chromeState().endStackZoomHeight).toBe(648);
    });

    it("is the stack's own height when the slot holds only a message drawn through an element that adds no box", () => {
      mount({ bottomCentre: [banner("tile", "message")] });
      resize(390, 800);
      place("bottom-centre", 800 - 12 - 40, 40);
      placeChild(leaf(0), 0, 0);
      placeChild(drawnBy(leaf(0)), 0, 40);
      triggerObservers();
      expect(chromeState().endStackZoomHeight).toBe(744 - 12 - 72);
    });

    it("is the stack's own height when no status message is shown", () => {
      mount({ bottomCentre: [drawUse] });
      resize(390, 800);
      place("bottom-centre", 800 - 12 - 100, 100);
      placeChild(leaf(0), 0, 0);
      placeChild(drawnBy(leaf(0)), 0, 100);
      triggerObservers();
      expect(chromeState().endStackZoomHeight).toBe(
        chromeState().endStackMaxHeight,
      );
    });

    it("is the stack's own height when the slot holds only a message and no row rises for it", () => {
      mount({ bottomCentre: [banner("tile", "message")] });
      resize(390, 800);
      place("bottom-centre", 800 - 12 - 40, 40);
      placeChild(leaf(0), 0, 0);
      placeChild(drawnBy(leaf(0)), 0, 40);
      triggerObservers();
      expect(chromeState().endStackZoomHeight).toBe(744 - 12 - 72);
    });
  });

  it("moves bottom-start clear of the side panel", () => {
    mount();
    resize(1024, 768);
    session.publishPanelEdge(372);
    expect(cssVar(chromeVars.bottomStartX)).toBe("372px");
    expect(cssVar(chromeVars.bottomLift)).toBe("0px");
  });

  it("tells the surfaces where the side panel ends", () => {
    mount();
    resize(1024, 768);
    expect(chromeState().panelEdge).toBeNull();
    session.publishPanelEdge(372);
    expect(chromeState().panelEdge).toBe(372);
  });

  it("tells the surfaces of an edge the sheet publishes as it draws, before the session is attached", () => {
    // With no ResizeObserver no measurement follows to tell the surfaces later.
    vi.stubGlobal("ResizeObserver", undefined);
    mount({ sheet: { ...sheet, detent: "full" } });
    expect(root().dataset.hideBottom).toBe("true");
  });

  it("observes slots that appear later and re-measures when one goes", () => {
    const stage = mount({ bottomCentre: undefined });
    resize(390, 800);
    stage.set({ bottomCentre: [drawUse] });
    expect(observers.isObserved(slot("bottom-centre"))).toBe(true);
    place("bottom-centre", 800 - 12 - 40, 40);
    triggerObservers();
    expect(cssVar(chromeVars.bottomStartRaise)).not.toBe("0px");
    stage.set({ bottomCentre: undefined });
    expect(cssVar(chromeVars.bottomStartRaise)).toBe("0px");
  });

  it("keeps each slot's element across draws", () => {
    const stage = mount();
    resize(390, 800);
    const before = slot("top-start");
    stage.set({ modal: true });
    expect(slot("top-start")).toBe(before);
    expect(observers.isObserved(before)).toBe(true);
  });

  it("measures again once the grid changes for a new layout", () => {
    mount();
    resize(390, 800);
    // The grid moves the end stack up to the first row in the panel layout,
    // without the stack itself changing size.
    Object.defineProperty(slot("end-stack"), "offsetTop", {
      configurable: true,
      get: () => (root().dataset.layout === "panel" ? 12 : 72),
    });
    mockRect(root(), { left: 0, top: 0, width: 1024, height: 800 });
    triggerObservers();
    expect(root().dataset.layout).toBe("panel");
    expect(chromeState().endStackMaxHeight).toBe(744 - 12 - 12);
  });

  it("keeps the narrow-screen default where ResizeObserver is missing", () => {
    vi.stubGlobal("ResizeObserver", undefined);
    mount();
    expect(chromeState().layout).toBe("sheet");
    expect(chromeState().endStackMaxHeight).toBeNull();
    expect(cssVar(chromeVars.bottomLift)).toBe("");
  });

  it("stops observing when it leaves the page", () => {
    const stage = mount();
    const measured = root();
    expect(observers.isObserved(measured)).toBe(true);
    stage.unmount();
    expect(observers.isObserved(measured)).toBe(false);
  });
});

describe("the chrome's map key slot", () => {
  /** Lays the key slot out where the grid puts it: its bottom edge a gap above the bottom row. */
  function placeKey(height: number, bottom = 732) {
    place("map-key", bottom - height, height);
    triggerObservers();
  }

  it("sits between the map and the bottom row in reading order, and is inert while modal", () => {
    const stage = mount({ mapKey });
    const key = slot("map-key");
    const precedes = (earlier: Element, later: Element) =>
      earlier.compareDocumentPosition(later) & Node.DOCUMENT_POSITION_FOLLOWING;
    expect(precedes(root().querySelector("main") as Element, key)).toBeTruthy();
    expect(precedes(key, slot("bottom-start"))).toBeTruthy();
    expect(key.hasAttribute("inert")).toBe(false);
    stage.set({ modal: true });
    expect(key.hasAttribute("inert")).toBe(true);
  });

  it("is left out when the host gives no key", () => {
    mount();
    expect(root().querySelector('[data-chrome="map-key"]')).toBeNull();
  });

  it("caps the key between the search pill and the bottom row", () => {
    mount({ mapKey });
    resize(390, 800);
    placeKey(200);
    // The pill ends at 60 and the bottom row starts at 744: a gap clear of each
    // leaves 660, and the key takes at most half of the 744 above the row.
    expect(cssVar(chromeVars.mapKeyRoom)).toBe(`${744 / 2}px`);
    expect(cssVar(chromeVars.mapKeyLift)).toBe("0px");
    expect(crowded("map-key")).toBe("false");
    expect(isInert("map-key")).toBe(false);
  });

  it("rides above the sheet with the bottom row, with less room", () => {
    mount({ mapKey });
    resize(390, 800);
    placeKey(60);
    const heights = computeDetentHeights({
      viewportHeight: 800,
      insetBottom: 0,
    });
    const lift = computeBottomSlotLayout({
      layout: "sheet",
      viewportWidth: 390,
      viewportHeight: 800,
      sheetTopEdge: 800 - heights.peek,
      sheetDetent: "peek",
      panelRightEdge: null,
      measureToolbarTop: null,
      inset: 12,
    }).bottomEndTranslateY;
    session.publishSheetTop(800 - heights.peek);
    session.publishSheetDetent("peek");
    expect(lift).toBeLessThan(0);
    // The key rides the sheet with the bottom row's own lift, which slides;
    // its base shift and room leave that lift out.
    expect(cssVar(chromeVars.bottomLift)).toBe(`${lift}px`);
    expect(cssVar(chromeVars.mapKeyLift)).toBe("0px");
    expect(cssVar(chromeVars.mapKeyRoom)).toBe(`${744 / 2}px`);
  });

  it("lifts it above a taller bottom row by the row's own position, not the row's lift twice", () => {
    mount({ mapKey });
    resize(390, 800);
    // A toolbar makes the row taller, so the key's natural bottom is already above it.
    place("bottom-centre", 700, 88);
    placeKey(60, 688);
    triggerObservers();
    const lift = 700 - 12 - (800 - 12);
    expect(cssVar(chromeVars.mapKeyLift)).toBe(`${744 - 12 - 688}px`);
    expect(cssVar(chromeVars.bottomStartRaise)).toBe(`${lift}px`);
  });

  it("hides while there is no room for the chip, and returns when there is", () => {
    mount({ mapKey });
    resize(320, 568);
    placeKey(60, 500);
    // A tall toolbar raises the bottom row by its height and the bottom inset,
    // -(406 + 12), from 512 to 94, leaving 94 - 12 - (60 + 12) = 10 px under
    // the pill. The key's base room leaves the raise out; CSS adds it.
    place("bottom-centre", 150, 406);
    triggerObservers();
    expect(cssVar(chromeVars.bottomStartRaise)).toBe(`${-(406 + 12)}px`);
    // Half of the 94 px left above the raised row is under the least room, and
    // the base room is what the raise leaves out, so the cap does not bind.
    expect(cssVar(chromeVars.mapKeyRoom)).toBe(`${512 - 12 - (60 + 12)}px`);
    // The render path lifts the row by the toolbar's top less the viewport
    // height, 150 - 568, the same -(406 + 12): the rooms it sets and the
    // key's crowding agree with the raise the observer wrote.
    expect(cssVar(chromeVars.bottomEndBesideRoom)).toBe(
      `${512 - (406 + 12) - 12 - 60}px`,
    );
    expect(crowded("map-key")).toBe("true");
    expect(isInert("map-key")).toBe(true);
    place("bottom-centre", 556, 0);
    triggerObservers();
    expect(crowded("map-key")).toBe("false");
    expect(isInert("map-key")).toBe(false);
  });

  it("takes the key's share from the row a toolbar has raised, and leaves the raise out of what it writes", () => {
    mount({ mapKey });
    resize(390, 800);
    placeKey(60);
    // A toolbar 100 px tall raises the row it shares width with by 100 + 12.
    place("bottom-centre", 800 - 12 - 100, 100);
    triggerObservers();
    const raise = Number.parseFloat(cssVar(chromeVars.mapKeyRaise));
    expect(raise).toBe(-(100 + 12));
    // The row now starts at 744 - 112 = 632: the key may take half of that, and
    // CSS adds the raise back, so what is written is 316 + 112. It is under the
    // 660 px of room, so the share binds.
    expect(cssVar(chromeVars.mapKeyRoom)).toBe(
      `${(744 + raise) / 2 - raise}px`,
    );
  });

  it("holds a key under a short search pill to half the map above the bottom row", () => {
    mount({ mapKey });
    resize(390, 800);
    placeKey(60);
    expect(cssVar(chromeVars.mapKeyRoom)).toBe(`${744 / 2}px`);
  });

  it("measures again once a slot has left the page, because the key's resting place moves with the row", () => {
    const stage = mount({ mapKey });
    resize(390, 800);
    const centre = slot("bottom-centre");
    // A taller bottom row (the toolbar) has the key rest 72 px higher.
    Object.defineProperty(slot("map-key"), "offsetTop", {
      get: () => (root().contains(centre) ? 600 : 672),
      configurable: true,
    });
    Object.defineProperty(slot("map-key"), "offsetHeight", {
      value: 60,
      configurable: true,
    });
    triggerObservers();
    expect(cssVar(chromeVars.mapKeyLift)).toBe(`${744 - 12 - 660}px`);

    stage.set({ bottomCentre: undefined });

    expect(cssVar(chromeVars.mapKeyLift)).toBe(`${744 - 12 - 732}px`);
  });

  it("sets nothing while the slot has no size, as when no layer has a key", () => {
    mount({ mapKey });
    resize(390, 800);
    placeKey(0);
    expect(cssVar(chromeVars.mapKeyRoom)).toBe("");
    expect(crowded("map-key")).toBe("false");
  });
});

describe("chromeVar", () => {
  it("writes a well-formed variable reference", () => {
    expect(chromeVar(chromeVars.width, "0px")).toBe("var(--chrome-width, 0px)");
  });
});

describe("the chrome with a real sheet", () => {
  const sheetAt = (detent: SheetDetent) => ({
    ...sheet,
    id: "options",
    detent,
  });

  it("rides the bottom slots above the sheet it draws", () => {
    const stage = mount({ sheet: sheetAt("half") });
    resize(390, 800);
    const heights = computeDetentHeights({
      viewportHeight: 800,
      insetBottom: 0,
    });
    expect(cssVar(chromeVars.bottomLift)).toBe(
      `${800 - heights.half - 12 - 788}px`,
    );
    stage.set({ sheet: sheetAt("full") });
    expect(root().dataset.hideBottom).toBe("true");
    expect(
      root().querySelector('[role="dialog"]')?.getAttribute("data-chrome"),
    ).toBe("sheet");
  });
});
