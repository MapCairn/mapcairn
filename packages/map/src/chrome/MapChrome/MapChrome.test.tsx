// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import {
  computeBottomSlotLayout,
  computeDetentHeights,
  createFakeServices,
  type SheetDetent,
} from "@mapcairn/core";
import { act, render, screen } from "@testing-library/react";
import { useLayoutEffect } from "react";
import { renderToString } from "react-dom/server";
import {
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import { privateElements } from "../../lit/privateElements";
import { ServicesProvider } from "../../services";
import { LiveRegionProvider } from "../../ui";
import { type ChromeLayoutValue, useChromeLayout } from "../layoutContext";
import { useSheetFeed } from "../Sheet";
import { type ChromeSurfaceValue, useChromeSurface } from "./chromeSurface";
import {
  mockRect,
  type ResizeObserverStub,
  stubResizeObserver,
  WiredSheet,
} from "./chromeTestHarness";
import { chromeVar, chromeVars } from "./chromeVars";
import { MapChrome, type MapChromeProps } from "./MapChrome";

let observers: ResizeObserverStub;

beforeEach(() => {
  observers = stubResizeObserver();
  vi.stubGlobal("requestAnimationFrame", () => 0);
  vi.stubGlobal("cancelAnimationFrame", () => {});
});

afterEach(() => {
  vi.unstubAllGlobals();
});

/** Captures the context values the chrome provides to its slots. */
let layoutValue: ChromeLayoutValue;
let surfaceValue: ChromeSurfaceValue;
function Probe() {
  layoutValue = useChromeLayout();
  surfaceValue = useChromeSurface();
  return <span>probe</span>;
}

function chrome(props: Partial<MapChromeProps> = {}) {
  return (
    <MapChrome
      background={<div data-testid="map">map</div>}
      topStart={<div>search</div>}
      endStack={<Probe />}
      bottomStart={<div>scale</div>}
      bottomEnd={<div>credits</div>}
      bottomCentre={<div>toolbar</div>}
      sheet={<div data-chrome="sheet">sheet</div>}
      modal={false}
      {...props}
    />
  );
}

function mount(
  props: Partial<MapChromeProps> = {},
  services = createFakeServices(),
) {
  const result = render(
    <ServicesProvider services={services}>
      <LiveRegionProvider>{chrome(props)}</LiveRegionProvider>
    </ServicesProvider>,
  );
  return {
    ...result,
    services,
    rerenderChrome(next: Partial<MapChromeProps>) {
      result.rerender(
        <ServicesProvider services={services}>
          <LiveRegionProvider>
            {chrome({ ...props, ...next })}
          </LiveRegionProvider>
        </ServicesProvider>,
      );
    },
  };
}

function root(): HTMLElement {
  return screen.getByTestId("map-chrome");
}

function slot(name: string): HTMLElement {
  const element = root().querySelector<HTMLElement>(`[data-chrome="${name}"]`);
  if (!element) {
    throw new Error(`No slot ${name}`);
  }
  return element;
}

/** Fakes the layout box of a slot, relative to the chrome root. */
function place(name: string, top: number, height: number, width = 0) {
  const element = root().querySelector(`[data-chrome="${name}"]`);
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
  const element = root().querySelector(`[data-chrome="${name}"]`);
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

/** Sizes the container, lays the slots out like a phone and reports a resize. */
function resize(
  width: number,
  height: number,
  tourHeight = 0,
  readoutHeight = 30,
) {
  mockRect(root(), { left: 0, top: 0, width, height });
  place("top-start", 12, 48);
  place("tour", 72, tourHeight);
  place("end-stack", 72, 300, 48);
  place("bottom-start", height - 12 - readoutHeight, readoutHeight);
  place("bottom-end", height - 12 - 44, 44);
  place("bottom-centre", height - 12, 0);
  act(() => {
    observers.trigger();
  });
}

function cssVar(name: string): string {
  return root().style.getPropertyValue(name);
}

describe("MapChrome structure", () => {
  it("renders every slot as one measurable element, in reading order", () => {
    mount();
    expect(root()).toHaveAttribute("data-chrome-root");
    const order = [
      slot("top-start"),
      slot("end-stack"),
      screen.getByText("sheet"),
      screen.getByRole("main"),
      slot("bottom-start"),
      slot("bottom-centre"),
      slot("bottom-end"),
    ];
    order.reduce((earlier, later) => {
      expect(
        earlier.compareDocumentPosition(later) &
          Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy();
      return later;
    });
    expect(screen.getByRole("main")).toContainElement(
      screen.getByTestId("map"),
    );
    expect(slot("top-start")).toHaveTextContent("search");
    expect(slot("bottom-end")).toHaveTextContent("credits");
  });

  it("makes everything but the sheet inert while modal", () => {
    const { rerenderChrome } = mount();
    const groups = [
      slot("top-start"),
      slot("end-stack"),
      screen.getByRole("main"),
      slot("bottom-start"),
      slot("bottom-centre"),
      slot("bottom-end"),
    ];
    for (const group of groups) {
      expect(group).not.toHaveAttribute("inert");
    }
    rerenderChrome({ modal: true });
    for (const group of groups) {
      expect(group).toHaveAttribute("inert");
    }
    expect(screen.getByText("sheet").closest("[inert]")).toBeNull();
  });

  it("leaves empty slots out", () => {
    render(
      <ServicesProvider services={createFakeServices()}>
        <MapChrome background={<div />} modal={false} />
      </ServicesProvider>,
    );
    expect(root().querySelectorAll("[data-chrome]")).toHaveLength(0);
    expect(screen.getByRole("main")).toBeInTheDocument();

    // With nothing to measure, the slots' edges fall back to the insets.
    mockRect(root(), { left: 0, top: 0, width: 390, height: 800 });
    act(() => {
      observers.trigger();
    });
    expect(cssVar(chromeVars.topStartBottom)).toBe("12px");
    expect(cssVar(chromeVars.endStackMaxHeight)).toBe(`${788 - 12 - 12}px`);
    expect(cssVar(chromeVars.bottomLift)).toBe("0px");
  });

  it("server-renders without a style attribute, in the sheet layout", () => {
    const html = renderToString(
      <ServicesProvider services={createFakeServices()}>
        {chrome()}
      </ServicesProvider>,
    );
    expect(html).toContain('data-layout="sheet"');
    expect(html).not.toMatch(/style=/);
  });

  it("server-renders the tour card's slot inert while the sheet is modal", () => {
    const html = renderToString(
      <ServicesProvider services={createFakeServices()}>
        {chrome({ modal: true, tour: <div>tour</div> })}
      </ServicesProvider>,
    );
    expect(html).toMatch(/data-chrome="tour"[^>]*inert/);
  });
});

describe("MapChrome layout", () => {
  it("measures its container and chooses the layout", () => {
    const onViewportChange = vi.fn();
    mount({ onViewportChange });
    expect(layoutValue.layout).toBe("sheet");

    resize(390, 800);
    expect(layoutValue.viewport).toEqual({ width: 390, height: 800 });
    expect(layoutValue.layout).toBe("sheet");
    expect(root()).toHaveAttribute("data-layout", "sheet");
    expect(onViewportChange).toHaveBeenLastCalledWith({
      width: 390,
      height: 800,
    });
    expect(cssVar(chromeVars.width)).toBe("390px");

    resize(1024, 768);
    expect(layoutValue.layout).toBe("panel");
    expect(root()).toHaveAttribute("data-layout", "panel");

    resize(700, 420);
    expect(layoutValue.layout).toBe("panel");
    expect(onViewportChange).toHaveBeenCalledTimes(3);

    // The same size again is not a change.
    resize(700, 420);
    expect(onViewportChange).toHaveBeenCalledTimes(3);
  });

  it("passes the pointer preference through", () => {
    const services = createFakeServices();
    services.fakes.preferences.set({ finePointer: false });
    mount({}, services);
    expect(layoutValue.finePointer).toBe(false);
    act(() => {
      services.fakes.preferences.set({ finePointer: true });
    });
    expect(layoutValue.finePointer).toBe(true);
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
    expect(surfaceValue.endStackMaxHeight).toBe(744 - 12 - 72);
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
    resize(390, 800, 0, 68);
    expect(cssVar(chromeVars.bottomEndRise)).toBe("24px");
    expect(cssVar(chromeVars.bottomEndRoom)).toBe(`${720 - 12 - 372}px`);
    expect(cssVar(chromeVars.bottomEndBesideRoom)).toBe(`${720 - 12 - 60}px`);
  });

  it("writes the popover's rise in the observer's own callback, before React renders", () => {
    mount();
    resize(390, 800);
    expect(cssVar(chromeVars.bottomEndRise)).toBe("0px");

    // The readout grows as the cursor coordinates appear. The callback runs
    // outside `act`, so React has not rendered when it returns: the rise must
    // already be on the root, so the popover is never painted at the old rise
    // beside the new readout.
    const environment = globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean };
    environment.IS_REACT_ACT_ENVIRONMENT = false;
    try {
      place("bottom-start", 800 - 12 - 68, 68);
      observers.trigger();
      expect(cssVar(chromeVars.bottomEndRise)).toBe("24px");
    } finally {
      environment.IS_REACT_ACT_ENVIRONMENT = true;
    }
    act(() => {});
    expect(cssVar(chromeVars.bottomEndRise)).toBe("24px");
  });

  it("measures the rise again when a lift changes with no slot resized, and keeps the lifts for the next observer callback", () => {
    mount();
    resize(1440, 900, 0, 68);
    span("bottom-start", 12, 112);
    span("bottom-end", 1384, 44);
    // The readout starts 24 px above the credits' slot.
    expect(cssVar(chromeVars.bottomEndRise)).toBe("24px");

    // A toolbar that reaches the end slot and not the readout lifts only the
    // end slot, which then no longer sits below the readout's top.
    place("bottom-centre", 900 - 12 - 150, 150, 400);
    span("bottom-centre", 1000, 400);
    act(() => {
      observers.trigger();
    });
    expect(cssVar(chromeVars.bottomEndRaise)).toBe(`${-(150 + 12)}px`);
    expect(cssVar(chromeVars.bottomEndRise)).toBe("0px");

    // The readout grows again, through the observer alone: the rise is worked
    // out at the lifts already in force, not at none.
    place("bottom-start", 900 - 12 - 400, 400);
    act(() => {
      observers.trigger();
    });
    expect(cssVar(chromeVars.bottomEndRise)).toBe(`${400 - 44 - 162}px`);
  });

  it("keeps the rise and measures the rooms from the lifted row while the sheet lifts it", () => {
    mount();
    resize(390, 800, 0, 68);
    const heights = computeDetentHeights({
      viewportHeight: 800,
      insetBottom: 0,
    });
    const top = 800 - heights.half;
    act(() => {
      layoutValue.publishSheetTop(top);
      surfaceValue.publishSheetDetent("half");
    });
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
    resize(390, 800, 0, 68);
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

  it("lifts the bottom slots above the sheet and hides them at full", () => {
    mount();
    resize(390, 800);
    expect(cssVar(chromeVars.bottomLift)).toBe("0px");
    const heights = computeDetentHeights({
      viewportHeight: 800,
      insetBottom: 0,
    });
    const top = 800 - heights.half;
    act(() => {
      layoutValue.publishSheetTop(top);
      surfaceValue.publishSheetDetent("half");
    });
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
    expect(root()).toHaveAttribute("data-hide-bottom", "false");
    // The end stack now stops above the lifted bottom row.
    expect(surfaceValue.endStackMaxHeight).toBe(
      744 + expected.bottomEndTranslateY - 12 - 72,
    );

    act(() => {
      layoutValue.publishSheetTop(12);
      surfaceValue.publishSheetDetent("full" satisfies SheetDetent);
    });
    expect(root()).toHaveAttribute("data-hide-bottom", "true");

    act(() => {
      layoutValue.publishSheetTop(null);
      surfaceValue.publishSheetDetent(null);
    });
    expect(cssVar(chromeVars.bottomLift)).toBe("0px");
    expect(root()).toHaveAttribute("data-hide-bottom", "false");
  });

  it("hides the tour card while it would run into the bottom row, and shows it again", () => {
    mount({ tour: <div>tour</div> });
    // A small phone: the welcome card (72 to 349) is clear of the bottom row
    // at rest (568 - 12 - 44 = 512).
    resize(320, 568, 277);
    expect(slot("tour")).toHaveAttribute("data-crowded", "false");
    expect(slot("tour")).not.toHaveAttribute("inert");

    // At half the bottom row rides above the sheet, whose top is above the
    // card's bottom edge, so the card gives way.
    const heights = computeDetentHeights({
      viewportHeight: 568,
      insetBottom: 0,
    });
    act(() => {
      layoutValue.publishSheetTop(568 - heights.half);
      surfaceValue.publishSheetDetent("half");
    });
    expect(slot("tour")).toHaveAttribute("data-crowded", "true");
    expect(slot("tour")).toHaveAttribute("inert");

    act(() => {
      layoutValue.publishSheetTop(null);
      surfaceValue.publishSheetDetent(null);
    });
    expect(slot("tour")).toHaveAttribute("data-crowded", "false");
  });

  it("keeps the tour card when the bottom row clears it, even beside a sheet", () => {
    mount({ tour: <div>tour</div> });
    resize(390, 844, 190);
    const heights = computeDetentHeights({
      viewportHeight: 844,
      insetBottom: 0,
    });
    act(() => {
      layoutValue.publishSheetTop(844 - heights.half);
      surfaceValue.publishSheetDetent("half");
    });
    expect(slot("tour")).toHaveAttribute("data-crowded", "false");
  });

  it("hides the tour card while something tall in bottom-centre lifts the bottom row to it, and shows it again", () => {
    mount({ tour: <div>tour</div> });
    resize(390, 800, 190);
    place("bottom-centre", 300, 40);
    act(() => {
      observers.trigger();
    });
    expect(slot("tour")).toHaveAttribute("data-crowded", "true");
    expect(slot("tour")).toHaveAttribute("inert");
    place("bottom-centre", 788, 0);
    act(() => {
      observers.trigger();
    });
    expect(slot("tour")).toHaveAttribute("data-crowded", "false");
    expect(slot("tour")).not.toHaveAttribute("inert");
  });

  it("tells the tour card its slot is hidden while the sheet is modal, and shown again after", () => {
    const view = mount({ tour: <div>tour</div>, modal: true });
    resize(390, 800, 190);
    expect(surfaceValue.tourHidden).toBe(true);
    expect(slot("tour")).toHaveAttribute("inert");
    view.rerenderChrome({ modal: false });
    expect(surfaceValue.tourHidden).toBe(false);
  });

  it("raises the start and end slots above the bottom-centre slot by its own height, in the observer's callback, and not the slot itself", () => {
    mount();
    resize(390, 800);
    expect(cssVar(chromeVars.bottomStartRaise)).toBe("0px");
    // The slot's own height and the gap the row keeps to the bottom edge.
    place("bottom-centre", 800 - 12 - 88, 88);
    act(() => {
      observers.trigger();
    });
    expect(cssVar(chromeVars.bottomStartRaise)).toBe(`${-(88 + 12)}px`);
    // The sheet's lift is a separate variable, so the slots slide with the
    // sheet and not with the toolbar.
    expect(cssVar(chromeVars.bottomLift)).toBe("0px");
    place("bottom-centre", 800 - 12, 0);
    act(() => {
      observers.trigger();
    });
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
      act(() => {
        observers.trigger();
      });
    }

    it("holds still while a centred toolbar is nowhere near it", () => {
      desktopRow({ left: 529, width: 382 });
      expect(cssVar(chromeVars.bottomStartRaise)).toBe("0px");
      expect(cssVar(chromeVars.bottomEndRaise)).toBe("0px");
      // Nothing is lifted, so the end stack keeps the room it had without the toolbar.
      expect(surfaceValue.endStackMaxHeight).toBe(900 - 72 - (44 + 12) - 12);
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
      mount({ mapKey: <div>key</div> });
      resize(1440, 900);
      span("bottom-start", 12, 112);
      span("bottom-end", 1384, 44);
      place("map-key", 600, 100);
      span("map-key", 12, 154);
      place("bottom-centre", 900 - 12 - 150, 150, 300);
      span("bottom-centre", 177, 300);
      act(() => {
        observers.trigger();
      });
      expect(cssVar(chromeVars.bottomStartRaise)).toBe("0px");
      expect(cssVar(chromeVars.bottomEndRaise)).toBe("0px");
      // The key stops a gap above the toolbar's top, from a gap above the row's top.
      expect(cssVar(chromeVars.mapKeyRaise)).toBe(
        `${900 - 12 - 150 - (900 - 12 - 44)}px`,
      );
    });

    it("holds the map key still when the toolbar is clear of it", () => {
      mount({ mapKey: <div>key</div> });
      resize(1440, 900);
      span("bottom-start", 12, 112);
      place("map-key", 600, 100);
      span("map-key", 12, 154);
      place("bottom-centre", 900 - 12 - 150, 150, 300);
      span("bottom-centre", 529, 300);
      act(() => {
        observers.trigger();
      });
      expect(cssVar(chromeVars.mapKeyRaise)).toBe("0px");
    });

    describe("the open credits popover", () => {
      /** A desktop row with the credits popover in bottom-end, drawn at `popover`. */
      function withPopover(
        popover: { left: number; width: number } | null,
        readout?: { top: number; height: number },
      ) {
        mount({
          bottomEnd: (
            <section
              data-chrome="attribution-popover"
              hidden={popover === null}
            >
              credits
            </section>
          ),
        });
        resize(1440, 900);
        if (readout) {
          place("bottom-start", readout.top, readout.height);
        }
        span("bottom-start", 12, 112);
        span("bottom-end", 1384, 44);
        place("bottom-centre", 900 - 12 - 150, 150, 465);
        span("bottom-centre", 177, 465);
        const element = root().querySelector<HTMLElement>(
          '[data-chrome="attribution-popover"]',
        );
        if (element && popover) {
          mockRect(element, { ...popover, top: 600, height: 120 });
        }
        act(() => {
          observers.trigger();
        });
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
        withPopover({ left: 590, width: 218 }, { top: 800, height: 88 });
        const element = root().querySelector<HTMLElement>(
          '[data-chrome="attribution-popover"]',
        );
        if (!element) {
          throw new Error("No popover");
        }
        element.dataset.readoutClear = "true";
        act(() => {
          observers.trigger();
        });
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
        const element = root().querySelector<HTMLElement>(
          '[data-chrome="attribution-popover"]',
        );
        if (!element) {
          throw new Error("No popover");
        }
        mockRect(element, { left: 590, top: 600, width: 218, height: 120 });
        element.dataset.placement = "beside";
        await vi.waitFor(() => {
          expect(cssVar(chromeVars.popoverCentreRise)).toBe("106px");
        });
      });
    });

    it("hides the tour card under a toolbar that shares its width, and keeps it beside one that does not", () => {
      mount({ tour: <div>tour</div> });
      resize(844, 390, 247);
      span("tour", 450, 320);
      place("bottom-centre", 390 - 12 - 158, 158, 382);
      span("bottom-centre", 231, 382);
      act(() => {
        observers.trigger();
      });
      expect(slot("tour")).toHaveAttribute("data-crowded", "true");
      span("bottom-centre", 12, 200);
      act(() => {
        observers.trigger();
      });
      expect(slot("tour")).toHaveAttribute("data-crowded", "false");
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
        act(() => {
          observers.trigger();
        });
        // The panel at the right asks 372 px of the readout and half of that of
        // the toolbar, both towards the left.
        act(() => {
          surfaceValue.publishPanelEdge(372);
        });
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
      act(() => {
        observers.trigger();
      });
      expect(cssVar(chromeVars.bottomStartRaise)).toBe("0px");
      // The panel asks the readout to move 372 px along, and the toolbar half of that.
      act(() => {
        surfaceValue.publishPanelEdge(372);
      });
      expect(cssVar(chromeVars.bottomStartRaise)).toBe(`${-(150 + 12)}px`);
      expect(cssVar(chromeVars.bottomEndRaise)).toBe("0px");
    });
  });

  it("treats anything shown in bottom-centre as an obstruction for the room it leaves", () => {
    mount();
    resize(390, 800);
    place("bottom-centre", 800 - 12 - 40, 40);
    act(() => {
      observers.trigger();
    });
    expect(cssVar(chromeVars.bottomStartRaise)).toBe(`${-(40 + 12)}px`);
    // The end stack stops a gap above the raised row.
    expect(surfaceValue.endStackMaxHeight).toBe(744 - 52 - 12 - 72);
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

    /** A status message (40 px, then an 8 px gap) above a toolbar (100 px), the slot 148 px tall. */
    function mountStatusAboveToolbar() {
      const result = mount({
        bottomCentre: (
          <>
            <div data-status-message="" data-testid="status">
              message
            </div>
            <div data-testid="toolbar">toolbar</div>
          </>
        ),
      });
      resize(390, 800);
      place("bottom-centre", 800 - 12 - 148, 148);
      placeChild(screen.getByTestId("status"), 0, 40);
      placeChild(screen.getByTestId("toolbar"), 48, 100);
      act(() => {
        observers.trigger();
      });
      return result;
    }

    it("leaves a status message out, so a message never shortens it", () => {
      mountStatusAboveToolbar();
      // The stack itself stops a gap above the row, which the whole slot lifts.
      expect(surfaceValue.endStackMaxHeight).toBe(744 - (148 + 12) - 12 - 72);
      // Without the message and its gap the slot is 100 px tall.
      expect(surfaceValue.endStackZoomHeight).toBe(744 - (100 + 12) - 12 - 72);
    });

    it("reads where a toolbar sits through an element that adds no box, which has no place of its own", () => {
      mount({
        bottomCentre: (
          <>
            <div data-status-message="" data-testid="status">
              message
            </div>
            <div style={{ display: "contents" }} data-testid="host">
              <section data-testid="toolbar">toolbar</section>
            </div>
          </>
        ),
      });
      resize(390, 800);
      place("bottom-centre", 800 - 12 - 148, 148);
      placeChild(screen.getByTestId("status"), 0, 40);
      // An element with `display: contents` has no offset of its own: a
      // browser reports 0.
      placeChild(screen.getByTestId("host"), 0, 0);
      placeChild(screen.getByTestId("toolbar"), 48, 100);
      act(() => {
        observers.trigger();
      });
      expect(surfaceValue.endStackZoomHeight).toBe(744 - (100 + 12) - 12 - 72);
    });

    it("reads through elements that add no box when one is inside another", () => {
      mount({
        bottomCentre: (
          <>
            <div data-status-message="" data-testid="status">
              message
            </div>
            <div style={{ display: "contents" }} data-testid="host">
              <div style={{ display: "contents" }} data-testid="inner">
                <section data-testid="toolbar">toolbar</section>
              </div>
            </div>
          </>
        ),
      });
      resize(390, 800);
      place("bottom-centre", 800 - 12 - 148, 148);
      placeChild(screen.getByTestId("status"), 0, 40);
      placeChild(screen.getByTestId("host"), 0, 0);
      placeChild(screen.getByTestId("inner"), 0, 0);
      placeChild(screen.getByTestId("toolbar"), 48, 100);
      act(() => {
        observers.trigger();
      });
      expect(surfaceValue.endStackZoomHeight).toBe(744 - (100 + 12) - 12 - 72);
    });

    it("falls back to the element's own place when one that adds no box has drawn nothing yet", () => {
      mount({
        bottomCentre: (
          <>
            <div data-status-message="" data-testid="status">
              message
            </div>
            <div style={{ display: "contents" }} data-testid="host" />
          </>
        ),
      });
      resize(390, 800);
      place("bottom-centre", 800 - 12 - 48, 48);
      placeChild(screen.getByTestId("status"), 0, 40);
      placeChild(screen.getByTestId("host"), 48, 0);
      act(() => {
        observers.trigger();
      });
      // The message and its gap (48 px, to where the empty host starts) are
      // taken out of the slot's height, not 0 px as a host's own offset says.
      expect(surfaceValue.endStackZoomHeight).toBe(648);
    });

    it("reads a status message drawn through an element that adds no box, from the box it draws", () => {
      mount({
        bottomCentre: (
          <>
            <div style={{ display: "contents" }} data-testid="host">
              <div data-status-message="" data-testid="status">
                message
              </div>
            </div>
            <div data-testid="toolbar">toolbar</div>
          </>
        ),
      });
      resize(390, 800);
      place("bottom-centre", 800 - 12 - 148, 148);
      placeChild(screen.getByTestId("host"), 0, 0);
      placeChild(screen.getByTestId("status"), 0, 40);
      placeChild(screen.getByTestId("toolbar"), 48, 100);
      act(() => {
        observers.trigger();
      });
      expect(surfaceValue.endStackZoomHeight).toBe(744 - (100 + 12) - 12 - 72);
    });

    it("is the stack's own height when the slot holds only a message drawn through an element that adds no box", () => {
      mount({
        bottomCentre: (
          <div style={{ display: "contents" }} data-testid="host">
            <div data-status-message="" data-testid="status">
              message
            </div>
          </div>
        ),
      });
      resize(390, 800);
      place("bottom-centre", 800 - 12 - 40, 40);
      placeChild(screen.getByTestId("host"), 0, 0);
      placeChild(screen.getByTestId("status"), 0, 40);
      act(() => {
        observers.trigger();
      });
      expect(surfaceValue.endStackZoomHeight).toBe(744 - 12 - 72);
    });

    it("is the stack's own height when no status message is shown", () => {
      mount({ bottomCentre: <div data-testid="toolbar">toolbar</div> });
      resize(390, 800);
      place("bottom-centre", 800 - 12 - 100, 100);
      placeChild(screen.getByTestId("toolbar"), 0, 100);
      act(() => {
        observers.trigger();
      });
      expect(surfaceValue.endStackZoomHeight).toBe(
        surfaceValue.endStackMaxHeight,
      );
    });

    it("counts a message below a toolbar as far as the next child or the slot's end", () => {
      mount({
        bottomCentre: (
          <>
            <div data-testid="toolbar">toolbar</div>
            <div data-status-message="" data-testid="status">
              message
            </div>
          </>
        ),
      });
      resize(390, 800);
      place("bottom-centre", 800 - 12 - 148, 148);
      placeChild(screen.getByTestId("toolbar"), 0, 100);
      placeChild(screen.getByTestId("status"), 108, 40);
      act(() => {
        observers.trigger();
      });
      // The space before the message stays with the toolbar: 108 px remain.
      expect(surfaceValue.endStackZoomHeight).toBe(744 - (108 + 12) - 12 - 72);
    });

    it("is the stack's own height when the slot holds only a message and no row rises for it", () => {
      mount({
        bottomCentre: (
          <div data-status-message="" data-testid="status">
            message
          </div>
        ),
      });
      resize(390, 800);
      place("bottom-centre", 800 - 12 - 40, 40);
      placeChild(screen.getByTestId("status"), 0, 40);
      act(() => {
        observers.trigger();
      });
      expect(surfaceValue.endStackZoomHeight).toBe(744 - 12 - 72);
    });
  });

  it("moves bottom-start clear of the side panel", () => {
    mount();
    resize(1024, 768);
    act(() => {
      surfaceValue.publishPanelEdge(372);
    });
    expect(cssVar(chromeVars.bottomStartX)).toBe("372px");
    expect(cssVar(chromeVars.bottomLift)).toBe("0px");
  });

  it("tells the surfaces where the side panel ends", () => {
    mount();
    resize(1024, 768);
    expect(layoutValue.panelEdge).toBeNull();
    act(() => {
      surfaceValue.publishPanelEdge(372);
    });
    expect(layoutValue.panelEdge).toBe(372);
  });

  it("tells the surfaces of a side panel edge published as a slot mounts, before the chrome listens", () => {
    // A child's layout effect runs before the chrome's own, and with no
    // ResizeObserver no measurement follows to tell the surfaces later.
    vi.stubGlobal("ResizeObserver", undefined);
    function PublishesOnMount() {
      const { publishPanelEdge } = useChromeSurface();
      useLayoutEffect(() => {
        publishPanelEdge(372);
      }, [publishPanelEdge]);
      return null;
    }
    mount({ sheet: <PublishesOnMount /> });
    expect(layoutValue.panelEdge).toBe(372);
  });

  it("observes slots that appear later and re-measures when one goes", () => {
    const { rerenderChrome } = mount({ bottomCentre: undefined });
    resize(390, 800);
    rerenderChrome({ bottomCentre: <div>toolbar</div> });
    expect(observers.isObserved(slot("bottom-centre"))).toBe(true);
    place("bottom-centre", 800 - 12 - 40, 40);
    act(() => {
      observers.trigger();
    });
    expect(cssVar(chromeVars.bottomStartRaise)).not.toBe("0px");
    rerenderChrome({ bottomCentre: undefined });
    expect(cssVar(chromeVars.bottomStartRaise)).toBe("0px");
  });

  it("keeps each slot's ref stable across renders", () => {
    const { rerenderChrome } = mount();
    resize(390, 800);
    const before = slot("top-start");
    rerenderChrome({ modal: true });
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
    act(() => {
      observers.trigger();
    });
    expect(root()).toHaveAttribute("data-layout", "panel");
    expect(surfaceValue.endStackMaxHeight).toBe(744 - 12 - 12);
  });

  it("keeps the narrow-screen default where ResizeObserver is missing", () => {
    vi.stubGlobal("ResizeObserver", undefined);
    const onViewportChange = vi.fn();
    mount({ onViewportChange });
    expect(layoutValue.layout).toBe("sheet");
    expect(surfaceValue.endStackMaxHeight).toBeNull();
    expect(onViewportChange).not.toHaveBeenCalled();
    expect(cssVar(chromeVars.bottomLift)).toBe("");
  });

  it("stops observing when unmounted", () => {
    const { unmount } = mount();
    expect(observers.active).toBe(1);
    unmount();
    expect(observers.active).toBe(0);
  });
});

describe("MapChrome map key slot", () => {
  /** Lays the key slot out where the grid puts it: its bottom edge a gap above the bottom row. */
  function placeKey(height: number, bottom = 732) {
    place("map-key", bottom - height, height);
    act(() => {
      observers.trigger();
    });
  }

  it("sits between the map and the bottom row in reading order, and is inert while modal", () => {
    const { rerenderChrome } = mount({ mapKey: <div>key</div> });
    const key = slot("map-key");
    expect(key).toHaveTextContent("key");
    expect(
      screen.getByRole("main").compareDocumentPosition(key) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(
      key.compareDocumentPosition(slot("bottom-start")) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(key).not.toHaveAttribute("inert");
    rerenderChrome({ modal: true });
    expect(key).toHaveAttribute("inert");
  });

  it("is left out when the host gives no key", () => {
    mount();
    expect(root().querySelector('[data-chrome="map-key"]')).toBeNull();
  });

  it("caps the key between the search pill and the bottom row", () => {
    mount({ mapKey: <div>key</div> });
    resize(390, 800);
    placeKey(200);
    // The pill ends at 60 and the bottom row starts at 744: a gap clear of each.
    expect(cssVar(chromeVars.mapKeyRoom)).toBe(`${744 - 12 - (60 + 12)}px`);
    expect(cssVar(chromeVars.mapKeyLift)).toBe("0px");
    expect(slot("map-key")).toHaveAttribute("data-crowded", "false");
    expect(slot("map-key")).not.toHaveAttribute("inert");
  });

  it("rides above the sheet with the bottom row, with less room", () => {
    mount({ mapKey: <div>key</div> });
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
    act(() => {
      layoutValue.publishSheetTop(800 - heights.peek);
      surfaceValue.publishSheetDetent("peek");
    });
    expect(lift).toBeLessThan(0);
    // The key rides the sheet with the bottom row's own lift, which slides;
    // its base shift and room leave that lift out.
    expect(cssVar(chromeVars.bottomLift)).toBe(`${lift}px`);
    expect(cssVar(chromeVars.mapKeyLift)).toBe("0px");
    expect(cssVar(chromeVars.mapKeyRoom)).toBe(`${744 - 12 - 72}px`);
  });

  it("lifts it above a taller bottom row by the row's own position, not the row's lift twice", () => {
    mount({ mapKey: <div>key</div> });
    resize(390, 800);
    // A toolbar makes the row taller, so the key's natural bottom is already above it.
    place("bottom-centre", 700, 88);
    placeKey(60, 688);
    act(() => {
      observers.trigger();
    });
    const lift = 700 - 12 - (800 - 12);
    expect(cssVar(chromeVars.mapKeyLift)).toBe(`${744 - 12 - 688}px`);
    expect(cssVar(chromeVars.bottomStartRaise)).toBe(`${lift}px`);
  });

  it("hides while there is no room for the chip, and returns when there is", () => {
    mount({ mapKey: <div>key</div> });
    resize(320, 568);
    placeKey(60, 500);
    // A tall toolbar raises the bottom row by its height and the bottom inset,
    // -(406 + 12), from 512 to 94, leaving 94 - 12 - (60 + 12) = 10 px under
    // the pill. The key's base room leaves the raise out; CSS adds it.
    place("bottom-centre", 150, 406);
    act(() => {
      observers.trigger();
    });
    expect(cssVar(chromeVars.bottomStartRaise)).toBe(`${-(406 + 12)}px`);
    expect(cssVar(chromeVars.mapKeyRoom)).toBe(`${512 - 12 - (60 + 12)}px`);
    // The render path lifts the row by the toolbar's top less the viewport
    // height, 150 - 568, the same -(406 + 12): the rooms it sets and the
    // key's crowding agree with the raise the observer wrote.
    expect(cssVar(chromeVars.bottomEndBesideRoom)).toBe(
      `${512 - (406 + 12) - 12 - 60}px`,
    );
    expect(slot("map-key")).toHaveAttribute("data-crowded", "true");
    expect(slot("map-key")).toHaveAttribute("inert");
    place("bottom-centre", 556, 0);
    act(() => {
      observers.trigger();
    });
    expect(slot("map-key")).toHaveAttribute("data-crowded", "false");
    expect(slot("map-key")).not.toHaveAttribute("inert");
  });

  it("keeps clear of the tour card while it shows, and uses the room under the search pill once it goes", () => {
    const view = mount({ mapKey: <div>key</div>, tour: <div>tour</div> });
    resize(390, 800, 190);
    placeKey(60);
    // The card ends at 262, so the key may use 744 - 12 - (262 + 12).
    expect(cssVar(chromeVars.mapKeyRoom)).toBe(`${744 - 12 - (262 + 12)}px`);
    view.rerenderChrome({ tour: undefined });
    act(() => {
      observers.trigger();
    });
    expect(cssVar(chromeVars.mapKeyRoom)).toBe(`${744 - 12 - (60 + 12)}px`);
  });

  it("places the key again when the tour card is hidden without any slot changing size", () => {
    const view = mount({ mapKey: <div>key</div>, tour: <div>tour</div> });
    resize(390, 800, 190);
    placeKey(60);
    expect(cssVar(chromeVars.mapKeyRoom)).toBe(`${744 - 12 - (262 + 12)}px`);
    // A modal hides the card by state alone; the slots keep their sizes, so
    // no observer round follows.
    view.rerenderChrome({ modal: true });
    expect(cssVar(chromeVars.mapKeyRoom)).toBe(`${744 - 12 - (60 + 12)}px`);
    expect(cssVar(chromeVars.mapKeyLift)).toBe("0px");
    view.rerenderChrome({ modal: false });
    expect(cssVar(chromeVars.mapKeyRoom)).toBe(`${744 - 12 - (262 + 12)}px`);
  });

  it("measures again once a slot has left the page, because the key's resting place moves with the row", () => {
    const view = mount({ mapKey: <div>key</div> });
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
    act(() => {
      observers.trigger();
    });
    expect(cssVar(chromeVars.mapKeyLift)).toBe(`${744 - 12 - 660}px`);

    view.rerenderChrome({ bottomCentre: undefined });

    expect(cssVar(chromeVars.mapKeyLift)).toBe(`${744 - 12 - 732}px`);
  });

  it("tells the layers how far up from the bottom edge the shown key reaches", () => {
    mount({ mapKey: <div>key</div> });
    resize(390, 800);
    expect(layoutValue.mapKeyClearance).toBeNull();
    placeKey(60);
    // The key rests from 672 to 732, so its top is 800 - 672 above the bottom.
    expect(layoutValue.mapKeyClearance).toBe(800 - 672);
  });

  it("tells the layers nothing about a key that has given way or is hidden at the full detent", () => {
    mount({ mapKey: <div>key</div> });
    resize(390, 800);
    placeKey(60);
    act(() => {
      layoutValue.publishSheetTop(12);
      surfaceValue.publishSheetDetent("full");
    });
    expect(layoutValue.mapKeyClearance).toBeNull();
    act(() => {
      layoutValue.publishSheetTop(null);
      surfaceValue.publishSheetDetent(null);
    });
    expect(layoutValue.mapKeyClearance).toBe(800 - 672);
    place("bottom-centre", 150, 406);
    act(() => {
      observers.trigger();
    });
    expect(slot("map-key")).toHaveAttribute("data-crowded", "true");
    expect(layoutValue.mapKeyClearance).toBeNull();
  });

  it("sets nothing while the slot has no size, as when no layer has a key", () => {
    mount({ mapKey: <div>key</div> });
    resize(390, 800);
    placeKey(0);
    expect(cssVar(chromeVars.mapKeyRoom)).toBe("");
    expect(slot("map-key")).toHaveAttribute("data-crowded", "false");
  });
});

describe("chrome internals outside a MapChrome", () => {
  it("give harmless defaults and well-formed variable references", () => {
    render(<Probe />);
    expect(surfaceValue.endStackMaxHeight).toBeNull();
    expect(() => {
      surfaceValue.publishSheetDetent("full");
      surfaceValue.publishPanelEdge(10);
    }).not.toThrow();
    expect(chromeVar(chromeVars.width, "0px")).toBe("var(--chrome-width, 0px)");
  });
});

describe("MapChrome with a real Sheet", () => {
  beforeAll(async () => {
    await privateElements.define();
  });

  function SheetHarness({ detent }: { detent: SheetDetent }) {
    const feed = useSheetFeed();
    return (
      <WiredSheet
        {...feed}
        id="options"
        open
        title="Map options"
        detent={detent}
        onClose={() => {}}
        onDetentChange={() => {}}
      />
    );
  }

  it("rides the bottom slots above the sheet it renders", () => {
    const { rerenderChrome } = mount({ sheet: <SheetHarness detent="half" /> });
    resize(390, 800);
    const heights = computeDetentHeights({
      viewportHeight: 800,
      insetBottom: 0,
    });
    expect(cssVar(chromeVars.bottomLift)).toBe(
      `${800 - heights.half - 12 - 788}px`,
    );
    rerenderChrome({ sheet: <SheetHarness detent="full" /> });
    expect(root()).toHaveAttribute("data-hide-bottom", "true");
    expect(screen.getByRole("dialog", { name: "Map options" })).toHaveAttribute(
      "data-chrome",
      "sheet",
    );
  });
});
