// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import {
  computeDetentHeights,
  createFakeServices,
  FakeClipboard,
  FakeMessageCatalogue,
  FakeSearchProvider,
  type SheetDetent,
} from "@mapcairn/core";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { createRef } from "react";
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
import { drawPendingElements } from "../../reactElementTestHarness";
import { ServicesProvider } from "../../services";
import {
  type ChromeLayoutValue,
  renderChrome,
  stubResizeObserver,
  testChromeLayout,
  WiredSheet,
} from "../MapChrome/chromeTestHarness";
import { type PinCardHandle, Sheet, type SheetProps } from "./Sheet";
import type { SheetFeed } from "./sheetFeed";

/** The properties of the sheet that do not come from the chrome. */
type SheetOwnProps = Omit<
  SheetProps,
  keyof SheetFeed | "messages" | "announce" | "reducedMotion"
>;

const VIEWPORT = { width: 390, height: 800 };
const HEIGHTS = computeDetentHeights({
  viewportHeight: VIEWPORT.height,
  insetBottom: 0,
});

beforeAll(async () => {
  await privateElements.define();
});

/** Animation frames queued by the component, flushed by the test. */
let frames: FrameRequestCallback[];
let now: number;

beforeEach(() => {
  frames = [];
  now = 1000;
  vi.stubGlobal("requestAnimationFrame", (callback: FrameRequestCallback) => {
    frames.push(callback);
    return frames.length;
  });
  vi.stubGlobal("cancelAnimationFrame", () => {});
  vi.spyOn(performance, "now").mockImplementation(() => now);
  Element.prototype.setPointerCapture ??= () => {};
  Element.prototype.releasePointerCapture ??= () => {};
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

function flushFrames(): void {
  act(() => {
    const queued = frames;
    frames = [];
    for (const callback of queued) {
      callback(now);
    }
  });
}

/** What the sheet publishes, and what the chrome around it says, as these tests give it. */
interface SheetSurface {
  readonly publishSheetDetent: SheetFeed["publishSheetDetent"];
  readonly publishPanelEdge: SheetFeed["publishPanelEdge"];
  readonly endStackMaxHeight: number | null;
  readonly tourHidden: boolean;
}

interface Setup {
  readonly props: SheetOwnProps;
  readonly layout: ChromeLayoutValue;
  readonly surface: SheetSurface;
}

function setup(
  overrides: Partial<SheetOwnProps> = {},
  layoutOverrides: Partial<ChromeLayoutValue> = {},
): Setup {
  return {
    props: {
      id: "map-options-sheet",
      open: true,
      title: "Map options",
      onClose: vi.fn(),
      detent: "half",
      onDetentChange: vi.fn(),
      onModalChange: vi.fn(),
      restoreFocus: vi.fn(),
      ...overrides,
    },
    layout: testChromeLayout({
      viewport: VIEWPORT,
      publishSheetTop: vi.fn(),
      ...layoutOverrides,
    }),
    surface: {
      publishSheetDetent: vi.fn(),
      publishPanelEdge: vi.fn(),
      endStackMaxHeight: null,
      tourHidden: false,
    },
  };
}

/** The sheet as the chrome feeds it from the layout and the surface. */
function ui(
  { props, layout, surface }: Setup,
  next: Partial<SheetOwnProps> = {},
) {
  return (
    <WiredSheet
      layout={layout.layout}
      viewportHeight={layout.viewport.height}
      publishSheetTop={layout.publishSheetTop}
      publishSheetDetent={surface.publishSheetDetent}
      publishPanelEdge={surface.publishPanelEdge}
      {...props}
      {...next}
    />
  );
}

function mount(state: Setup) {
  return renderChrome(ui(state), { map: null });
}

function sheet(): HTMLElement {
  return screen.getByTestId("map-options-sheet");
}

function handle(): HTMLElement {
  return screen.getByRole("button", { name: "Resize panel" });
}

function closeButton(): HTMLElement {
  return screen.getByRole("button", { name: "Close" });
}

function offset(): number {
  return Number.parseFloat(sheet().style.getPropertyValue("--sheet-offset"));
}

describe("Sheet in the sheet layout", () => {
  it("is a dialog labelled by its heading, non-modal below full", () => {
    const state = setup();
    mount(state);
    const dialog = screen.getByRole("dialog", { name: "Map options" });
    expect(dialog).toBe(sheet());
    expect(dialog).toHaveAttribute("id", "map-options-sheet");
    expect(dialog).toHaveAttribute("data-chrome", "sheet");
    expect(dialog).not.toHaveAttribute("aria-modal");
    expect(dialog).not.toHaveAttribute("inert");
    expect(
      screen.getByRole("heading", { level: 2, name: "Map options" }),
    ).toHaveAttribute("tabindex", "-1");
    expect(state.props.onModalChange).toHaveBeenLastCalledWith(false);
  });

  it("takes its test id from the one given, and from its id without one", () => {
    mount(setup({ testId: "another" }));
    expect(screen.getByTestId("another")).toHaveAttribute(
      "id",
      "map-options-sheet",
    );
  });

  it("moves focus to the heading on open and calls restoreFocus after close", async () => {
    const state = setup({ open: false });
    const { rerenderChrome } = mount(state);
    expect(sheet()).toHaveAttribute("inert");
    expect(state.props.restoreFocus).not.toHaveBeenCalled();

    rerenderChrome(ui(state, { open: true }));
    expect(document.activeElement).toBe(
      screen.getByRole("heading", { name: "Map options" }),
    );
    expect(sheet()).not.toHaveAttribute("inert");

    await act(async () => rerenderChrome(ui(state, { open: false })));
    expect(state.props.restoreFocus).toHaveBeenCalledOnce();
    expect(sheet()).toHaveAttribute("inert");
  });

  it("closes with the Close button and with Escape at every detent", () => {
    for (const detent of ["peek", "half", "full"] as const) {
      const state = setup({ detent });
      const { unmount } = mount(state);
      fireEvent.click(closeButton());
      fireEvent.keyDown(screen.getByRole("heading"), { key: "Escape" });
      expect(state.props.onClose).toHaveBeenCalledTimes(2);
      unmount();
    }
  });

  it("ignores Escape while closed", () => {
    const state = setup({ open: false });
    mount(state);
    fireEvent.keyDown(sheet(), { key: "Escape" });
    expect(state.props.onClose).not.toHaveBeenCalled();
  });

  it("cycles detents with the handle and steps with the arrow keys", () => {
    const state = setup({ detent: "half" });
    mount(state);
    expect(handle().tagName).toBe("BUTTON");
    fireEvent.click(handle());
    expect(state.props.onDetentChange).toHaveBeenLastCalledWith("full");
    fireEvent.keyDown(handle(), { key: "ArrowUp" });
    expect(state.props.onDetentChange).toHaveBeenLastCalledWith("full");
    fireEvent.keyDown(handle(), { key: "ArrowDown" });
    expect(state.props.onDetentChange).toHaveBeenLastCalledWith("peek");
    expect(state.props.onDetentChange).toHaveBeenCalledTimes(3);
  });

  it("does nothing for an arrow key at the end of the range", () => {
    const state = setup({ detent: "full" });
    mount(state);
    fireEvent.keyDown(handle(), { key: "ArrowUp" });
    fireEvent.keyDown(handle(), { key: "Home" });
    expect(state.props.onDetentChange).not.toHaveBeenCalled();
  });

  it("is modal at full: aria-modal, onModalChange and a Tab loop", () => {
    const state = setup({ detent: "half" });
    const { rerenderChrome } = mount(state);
    rerenderChrome(ui(state, { detent: "full" }));
    expect(sheet()).toHaveAttribute("aria-modal", "true");
    expect(state.props.onModalChange).toHaveBeenLastCalledWith(true);

    closeButton().focus();
    const forward = fireEvent.keyDown(closeButton(), { key: "Tab" });
    expect(forward).toBe(false);
    expect(document.activeElement).toBe(handle());

    const backward = fireEvent.keyDown(handle(), {
      key: "Tab",
      shiftKey: true,
    });
    expect(backward).toBe(false);
    expect(document.activeElement).toBe(closeButton());

    // From the heading (not in the tab order), Shift+Tab wraps to the end.
    screen.getByRole("heading").focus();
    fireEvent.keyDown(screen.getByRole("heading"), {
      key: "Tab",
      shiftKey: true,
    });
    expect(document.activeElement).toBe(closeButton());

    // Tab inside the range is left to the browser.
    handle().focus();
    expect(fireEvent.keyDown(handle(), { key: "Tab" })).toBe(true);
  });

  it("wraps focus at full through sentinels at both ends, for browsers whose Tab skips links and buttons", () => {
    const state = setup({ detent: "full" });
    mount(state);
    const sentinels = sheet().querySelectorAll<HTMLElement>(
      "[data-focus-sentinel]",
    );
    expect(sentinels).toHaveLength(2);
    const [start, end] = sentinels;
    if (!start || !end) {
      throw new Error("No sentinels");
    }
    expect(sheet().firstElementChild).toBe(start);
    expect(sheet().lastElementChild).toBe(end);
    for (const sentinel of [start, end]) {
      expect(sentinel.tabIndex).toBe(0);
    }

    // Safari's default Tab passes the last link and reaches the end sentinel,
    // which hands focus to the first control.
    end.focus();
    expect(document.activeElement).toBe(handle());
    // Shift+Tab past the first control reaches the start sentinel, which
    // hands focus to the last control.
    start.focus();
    expect(document.activeElement).toBe(closeButton());

    // The sentinels are not ends of the keyboard loop themselves.
    closeButton().focus();
    fireEvent.keyDown(closeButton(), { key: "Tab" });
    expect(document.activeElement).toBe(handle());
  });

  it("leaves Tab alone below full", () => {
    const state = setup({ detent: "half" });
    mount(state);
    closeButton().focus();
    expect(fireEvent.keyDown(closeButton(), { key: "Tab" })).toBe(true);
    expect(sheet().querySelector("[data-focus-sentinel]")).toBeNull();
  });

  it("announces detent changes, but not the first opening", () => {
    vi.useFakeTimers();
    const state = setup({ detent: "half" });
    const { rerenderChrome, services } = mount(state);
    act(() => {
      vi.advanceTimersByTime(1000);
    });
    expect(screen.getByTestId("live-region-polite")).toHaveTextContent("");
    rerenderChrome(ui(state, { detent: "full" }));
    act(() => {
      vi.advanceTimersByTime(1000);
    });
    expect(screen.getByTestId("live-region-polite")).toHaveTextContent(
      "Panel full height",
    );
    expect(services.fakes.messages.calls).toContainEqual({
      key: "announce.detent.full",
      params: {},
    });
  });

  it("publishes its top edge and detent, and clears them when closed", () => {
    const state = setup({ detent: "half" });
    const { rerenderChrome, unmount } = mount(state);
    expect(state.layout.publishSheetTop).toHaveBeenLastCalledWith(
      VIEWPORT.height - HEIGHTS.half,
    );
    expect(state.surface.publishSheetDetent).toHaveBeenLastCalledWith("half");
    expect(offset()).toBe(HEIGHTS.full - HEIGHTS.half);
    expect(sheet().style.getPropertyValue("--sheet-full-height")).toBe(
      `${HEIGHTS.full}px`,
    );

    rerenderChrome(ui(state, { detent: "peek" }));
    expect(state.layout.publishSheetTop).toHaveBeenLastCalledWith(
      VIEWPORT.height - HEIGHTS.peek,
    );
    expect(offset()).toBe(HEIGHTS.full - HEIGHTS.peek);

    rerenderChrome(ui(state, { open: false }));
    expect(state.layout.publishSheetTop).toHaveBeenLastCalledWith(null);
    expect(state.surface.publishSheetDetent).toHaveBeenLastCalledWith(null);
    expect(state.surface.publishPanelEdge).toHaveBeenLastCalledWith(null);

    rerenderChrome(ui(state, { open: true }));
    unmount();
    expect(state.layout.publishSheetTop).toHaveBeenLastCalledWith(null);
  });

  it("follows the chrome's height, so the detents are taken from the container's", () => {
    const state = setup({ detent: "half" });
    const { rerenderChrome } = mount(state);
    const taller = computeDetentHeights({
      viewportHeight: 1000,
      insetBottom: 0,
    });
    rerenderChrome(
      ui({
        ...state,
        layout: testChromeLayout({
          viewport: { width: 390, height: 1000 },
          publishSheetTop: state.layout.publishSheetTop,
        }),
      }),
    );
    expect(state.layout.publishSheetTop).toHaveBeenLastCalledWith(
      1000 - taller.half,
    );
    expect(offset()).toBe(taller.full - taller.half);
  });

  describe("dragging", () => {
    function press(target: Element, clientY: number) {
      fireEvent.pointerDown(target, {
        pointerId: 1,
        button: 0,
        clientY,
        pointerType: "touch",
      });
    }
    function move(clientY: number, after = 16) {
      now += after;
      fireEvent.pointerMove(handle(), { pointerId: 1, clientY });
    }

    it("follows the pointer with a transform and snaps on release", () => {
      const state = setup({ detent: "half" });
      mount(state);
      press(handle(), 400);
      expect(sheet()).toHaveAttribute("data-dragging", "true");
      move(380, 200);
      // 20 px further up from half.
      expect(offset()).toBe(HEIGHTS.full - HEIGHTS.half - 20);
      flushFrames();
      expect(state.layout.publishSheetTop).toHaveBeenLastCalledWith(
        VIEWPORT.height - HEIGHTS.half - 20,
      );
      move(120, 400);
      fireEvent.pointerUp(handle(), { pointerId: 1, clientY: 120 });
      expect(sheet()).not.toHaveAttribute("data-dragging");
      expect(state.props.onDetentChange).toHaveBeenLastCalledWith("full");
      expect(offset()).toBe(0);
      // The pointer click that follows a drag does not also cycle.
      fireEvent.click(handle(), { detail: 1 });
      expect(state.props.onDetentChange).toHaveBeenCalledOnce();
    });

    it("throttles publishing to one per animation frame", () => {
      const state = setup({ detent: "half" });
      mount(state);
      const calls = vi.mocked(state.layout.publishSheetTop).mock.calls.length;
      press(handle(), 400);
      move(390);
      move(380);
      move(370);
      expect(vi.mocked(state.layout.publishSheetTop).mock.calls.length).toBe(
        calls,
      );
      flushFrames();
      expect(vi.mocked(state.layout.publishSheetTop).mock.calls.length).toBe(
        calls + 1,
      );
      expect(state.layout.publishSheetTop).toHaveBeenLastCalledWith(
        VIEWPORT.height - HEIGHTS.half - 30,
      );
    });

    it("treats a fast downward flick as a fling to the next detent down", () => {
      const state = setup({ detent: "half" });
      mount(state);
      press(handle(), 400);
      move(420, 10);
      move(460, 10);
      fireEvent.pointerUp(handle(), { pointerId: 1, clientY: 460 });
      expect(state.props.onDetentChange).toHaveBeenLastCalledWith("peek");
    });

    it("rubber-bands past the extremes", () => {
      const state = setup({ detent: "full" });
      mount(state);
      press(handle(), 100);
      move(0, 300);
      expect(offset()).toBeLessThan(0);
      expect(offset()).toBeGreaterThan(-48);
    });

    it("snaps back to the current detent after a slow, small drag", () => {
      const state = setup({ detent: "half" });
      mount(state);
      press(handle(), 400);
      move(395, 500);
      move(394, 500);
      fireEvent.pointerUp(handle(), { pointerId: 1, clientY: 394 });
      expect(state.props.onDetentChange).not.toHaveBeenCalled();
      expect(offset()).toBe(HEIGHTS.full - HEIGHTS.half);
    });

    it("snaps back when the pointer is cancelled", () => {
      const state = setup({ detent: "half" });
      mount(state);
      press(handle(), 400);
      move(200, 300);
      fireEvent.pointerCancel(handle(), { pointerId: 1 });
      expect(state.props.onDetentChange).not.toHaveBeenCalled();
      expect(offset()).toBe(HEIGHTS.full - HEIGHTS.half);
      expect(sheet()).not.toHaveAttribute("data-dragging");
    });

    it("drags from the header too, but not from the Close button", () => {
      const state = setup({ detent: "half" });
      mount(state);
      press(closeButton(), 400);
      expect(sheet()).not.toHaveAttribute("data-dragging");
      press(screen.getByRole("heading"), 400);
      expect(sheet()).toHaveAttribute("data-dragging", "true");
    });

    it("ignores other pointers and secondary mouse buttons", () => {
      const state = setup({ detent: "half" });
      mount(state);
      fireEvent.pointerDown(handle(), {
        pointerId: 1,
        button: 2,
        clientY: 400,
        pointerType: "mouse",
      });
      expect(sheet()).not.toHaveAttribute("data-dragging");
      press(handle(), 400);
      fireEvent.pointerMove(handle(), { pointerId: 2, clientY: 100 });
      expect(offset()).toBe(HEIGHTS.full - HEIGHTS.half);
      fireEvent.pointerUp(handle(), { pointerId: 2, clientY: 100 });
      fireEvent.pointerCancel(handle(), { pointerId: 2 });
      expect(sheet()).toHaveAttribute("data-dragging", "true");
      // A second press while one drag is live does not restart it.
      press(handle(), 100);
      move(390);
      expect(offset()).toBe(HEIGHTS.full - HEIGHTS.half - 10);
    });

    it("puts the sheet back on its detent after a press that wobbles under the drag slop", () => {
      const state = setup({ detent: "half" });
      mount(state);
      press(handle(), 400);
      move(397);
      flushFrames();
      fireEvent.pointerUp(handle(), { pointerId: 1, clientY: 397 });
      expect(state.props.onDetentChange).not.toHaveBeenCalled();
      expect(offset()).toBe(HEIGHTS.full - HEIGHTS.half);
      expect(state.layout.publishSheetTop).toHaveBeenLastCalledWith(
        VIEWPORT.height - HEIGHTS.half,
      );
    });

    it("treats a press that does not move as a tap, which cycles", () => {
      const state = setup({ detent: "peek" });
      mount(state);
      press(handle(), 400);
      move(398);
      fireEvent.pointerUp(handle(), { pointerId: 1, clientY: 398 });
      expect(sheet()).not.toHaveAttribute("data-dragging");
      fireEvent.click(handle());
      expect(state.props.onDetentChange).toHaveBeenCalledExactlyOnceWith(
        "half",
      );
    });
  });

  /**
   * These tests model how a browser routes pointer events: while an element
   * holds pointer capture, moves and the release go to it rather than to the
   * element under the pointer, and a mouse click goes to the nearest common
   * ancestor of the press and release targets. A touch tap's click goes to the
   * tapped element.
   */
  describe("pointer clicks, taps and drags in a browser", () => {
    let captured: Element | null;

    beforeEach(() => {
      captured = null;
      Element.prototype.hasPointerCapture ??= () => false;
      vi.spyOn(Element.prototype, "setPointerCapture").mockImplementation(
        function (this: Element) {
          captured = this;
        },
      );
      vi.spyOn(Element.prototype, "releasePointerCapture").mockImplementation(
        function (this: Element) {
          if (captured === this) {
            captured = null;
          }
        },
      );
      vi.spyOn(Element.prototype, "hasPointerCapture").mockImplementation(
        function (this: Element) {
          return captured === this;
        },
      );
    });

    function commonAncestor(a: Element, b: Element): Element {
      let node: Element | null = a;
      while (node && !node.contains(b)) {
        node = node.parentElement;
      }
      return node ?? document.body;
    }

    type PointerType = "mouse" | "touch" | "pen";

    /** Presses on `target`, moves over each of `path`, and releases over `over`. */
    function gesture(
      pointerType: PointerType,
      target: Element,
      startY: number,
      path: readonly { readonly over: Element; readonly clientY: number }[],
      release: { readonly over: Element; readonly clientY: number },
    ): Element {
      const init = { pointerId: 7, button: 0, pointerType };
      fireEvent.pointerDown(target, { ...init, clientY: startY });
      for (const step of path) {
        now += 16;
        fireEvent.pointerMove(captured ?? step.over, {
          ...init,
          clientY: step.clientY,
        });
      }
      const upTarget = captured ?? release.over;
      fireEvent.pointerUp(upTarget, { ...init, clientY: release.clientY });
      return upTarget;
    }

    /** A mouse or pen click: press and release on `target`, then the click. */
    function pointerClick(target: Element, pointerType: PointerType): void {
      const upTarget = gesture(pointerType, target, 400, [], {
        over: target,
        clientY: 400,
      });
      fireEvent.click(commonAncestor(target, upTarget), { detail: 1 });
    }

    it("cycles once for a mouse click on the handle", () => {
      const state = setup({ detent: "half" });
      mount(state);
      pointerClick(handle(), "mouse");
      expect(state.props.onDetentChange).toHaveBeenCalledExactlyOnceWith(
        "full",
      );
      expect(sheet()).not.toHaveAttribute("data-dragging");
    });

    it("cycles once for a mouse click on the handle's grabber bar", () => {
      const state = setup({ detent: "peek" });
      mount(state);
      const grabber = handle().querySelector("span");
      expect(grabber).not.toBeNull();
      pointerClick(grabber as Element, "mouse");
      expect(state.props.onDetentChange).toHaveBeenCalledExactlyOnceWith(
        "half",
      );
    });

    it("cycles once for a pen click on the handle", () => {
      const state = setup({ detent: "half" });
      mount(state);
      pointerClick(handle(), "pen");
      expect(state.props.onDetentChange).toHaveBeenCalledExactlyOnceWith(
        "full",
      );
    });

    it("cycles once for a touch tap on the handle", () => {
      const state = setup({ detent: "full" });
      mount(state);
      gesture("touch", handle(), 400, [{ over: handle(), clientY: 402 }], {
        over: handle(),
        clientY: 402,
      });
      fireEvent.click(handle(), { detail: 1 });
      expect(state.props.onDetentChange).toHaveBeenCalledExactlyOnceWith(
        "peek",
      );
    });

    it("drags with the mouse when the pointer leaves the header, and the click after it does not cycle", () => {
      const state = setup({ detent: "half" });
      mount(state);
      fireEvent.pointerDown(handle(), {
        pointerId: 7,
        button: 0,
        clientY: 400,
        pointerType: "mouse",
      });
      now += 16;
      fireEvent.pointerMove(captured ?? document.body, {
        pointerId: 7,
        clientY: 370,
        pointerType: "mouse",
      });
      // The first move already leaves the header; the sheet still follows.
      expect(offset()).toBe(HEIGHTS.full - HEIGHTS.half - 30);
      fireEvent.pointerCancel(captured ?? document.body, {
        pointerId: 7,
        pointerType: "mouse",
      });
      expect(offset()).toBe(HEIGHTS.full - HEIGHTS.half);

      // A long mouse drag up snaps to full, and its click does not cycle on.
      const longUp = gesture(
        "mouse",
        handle(),
        400,
        [
          { over: document.body, clientY: 300 },
          { over: document.body, clientY: 120 },
        ],
        { over: document.body, clientY: 120 },
      );
      fireEvent.click(commonAncestor(handle(), longUp), { detail: 1 });
      expect(state.props.onDetentChange).toHaveBeenCalledExactlyOnceWith(
        "full",
      );
      expect(offset()).toBe(0);
    });

    it("still cycles from the keyboard after a drag that no click followed", () => {
      const state = setup({ detent: "half" });
      mount(state);
      // A touch flick down, long enough that the browser sends no click.
      gesture("touch", handle(), 400, [{ over: handle(), clientY: 430 }], {
        over: handle(),
        clientY: 430,
      });
      expect(state.props.onDetentChange).toHaveBeenCalledExactlyOnceWith(
        "peek",
      );
      // Enter or Space on a button fires a click with no pointer press.
      fireEvent.click(handle(), { detail: 0 });
      expect(state.props.onDetentChange).toHaveBeenCalledTimes(2);
      expect(state.props.onDetentChange).toHaveBeenLastCalledWith("full");
    });

    it("cycles on the next handle click after a drag from the heading", () => {
      const state = setup({ detent: "half" });
      mount(state);
      const heading = screen.getByRole("heading");
      const upTarget = gesture(
        "mouse",
        heading,
        400,
        [{ over: document.body, clientY: 430 }],
        { over: document.body, clientY: 430 },
      );
      fireEvent.click(commonAncestor(heading, upTarget), { detail: 1 });
      expect(state.props.onDetentChange).toHaveBeenCalledExactlyOnceWith(
        "peek",
      );
      // Enter or Space on the handle still cycles.
      fireEvent.click(handle(), { detail: 0 });
      expect(state.props.onDetentChange).toHaveBeenCalledTimes(2);
      expect(state.props.onDetentChange).toHaveBeenLastCalledWith("full");
      pointerClick(handle(), "mouse");
      expect(state.props.onDetentChange).toHaveBeenCalledTimes(3);
    });

    it("releases the capture it took when the press ends", () => {
      const state = setup({ detent: "half" });
      mount(state);
      gesture("mouse", handle(), 400, [], { over: handle(), clientY: 400 });
      expect(captured).toBeNull();
    });

    it("snaps back when it loses pointer capture mid-drag, and ignores a loss after release", () => {
      const state = setup({ detent: "half" });
      mount(state);
      fireEvent.pointerDown(handle(), {
        pointerId: 7,
        button: 0,
        clientY: 400,
        pointerType: "touch",
      });
      now += 100;
      fireEvent.pointerMove(handle(), { pointerId: 7, clientY: 300 });
      expect(offset()).toBe(HEIGHTS.full - HEIGHTS.half - 100);
      fireEvent.lostPointerCapture(handle(), { pointerId: 8 });
      expect(sheet()).toHaveAttribute("data-dragging", "true");
      fireEvent.lostPointerCapture(handle(), { pointerId: 7 });
      expect(sheet()).not.toHaveAttribute("data-dragging");
      expect(offset()).toBe(HEIGHTS.full - HEIGHTS.half);
      fireEvent.lostPointerCapture(handle(), { pointerId: 7 });
      fireEvent.pointerUp(handle(), { pointerId: 7, clientY: 300 });
      expect(state.props.onDetentChange).not.toHaveBeenCalled();
    });
  });
});

describe("Sheet in the panel layout", () => {
  it("is a labelled complementary region with no handle and no modality", () => {
    const state = setup({ detent: "full" }, { layout: "panel" });
    mount(state);
    const panel = screen.getByRole("complementary", { name: "Map options" });
    expect(panel).toHaveAttribute("data-layout", "panel");
    expect(panel).not.toHaveAttribute("aria-modal");
    expect(screen.queryByRole("button", { name: "Resize panel" })).toBeNull();
    expect(state.props.onModalChange).toHaveBeenLastCalledWith(false);
    expect(state.layout.publishSheetTop).toHaveBeenLastCalledWith(null);
    expect(state.surface.publishSheetDetent).toHaveBeenLastCalledWith(null);
  });

  it("moves focus to the heading on open, closes on Escape and does not trap Tab", () => {
    const state = setup({ open: false }, { layout: "panel" });
    const { rerenderChrome } = mount(state);
    rerenderChrome(ui(state, { open: true }));
    expect(document.activeElement).toBe(screen.getByRole("heading"));
    closeButton().focus();
    expect(fireEvent.keyDown(closeButton(), { key: "Tab" })).toBe(true);
    fireEvent.keyDown(closeButton(), { key: "Escape" });
    expect(state.props.onClose).toHaveBeenCalledOnce();
  });

  it("publishes its right edge, and again when it resizes", () => {
    const observers = stubResizeObserver();
    const state = setup({}, { layout: "panel" });
    const { rerenderChrome } = mount(state);
    const panel = screen.getByRole("complementary");
    expect(state.surface.publishPanelEdge).toHaveBeenLastCalledWith(0);
    Object.defineProperty(panel, "offsetLeft", { value: 12 });
    Object.defineProperty(panel, "offsetWidth", { value: 360 });
    act(() => {
      observers.trigger();
    });
    expect(state.surface.publishPanelEdge).toHaveBeenLastCalledWith(372);
    rerenderChrome(ui(state, { open: false }));
    expect(state.surface.publishPanelEdge).toHaveBeenLastCalledWith(null);
    expect(observers.active).toBe(0);
  });

  it("ignores pointer drags", () => {
    const state = setup({}, { layout: "panel" });
    mount(state);
    fireEvent.pointerDown(screen.getByRole("heading"), {
      pointerId: 1,
      button: 0,
      clientY: 10,
    });
    expect(screen.getByRole("complementary")).not.toHaveAttribute(
      "data-dragging",
    );
  });
});

describe("Sheet server rendering", () => {
  it("renders nothing, because the sheet is drawn in a browser", () => {
    const html = renderToString(
      <ServicesProvider services={createFakeServices()}>
        <WiredSheet
          id="s"
          open
          title="Map options"
          onClose={() => {}}
          detent={"half" satisfies SheetDetent}
          onDetentChange={() => {}}
          layout="sheet"
          viewportHeight={800}
          publishSheetTop={() => {}}
          publishSheetDetent={() => {}}
          publishPanelEdge={() => {}}
        />
      </ServicesProvider>,
    );
    expect(html).toBe("");
  });
});

describe("Sheet with only the properties it is given", () => {
  it("words itself and announces with the catalogue and announcer it is given", async () => {
    const messages = new FakeMessageCatalogue({
      overrides: { "chrome.sheet.close": "Maak toe" },
    });
    const announce = vi.fn();
    const state = setup({ detent: "half" });
    const view = render(
      <Sheet
        {...state.props}
        messages={messages}
        announce={announce}
        reducedMotion
        layout={state.layout.layout}
        viewportHeight={state.layout.viewport.height}
        publishSheetTop={state.layout.publishSheetTop}
        publishSheetDetent={state.surface.publishSheetDetent}
        publishPanelEdge={state.surface.publishPanelEdge}
      />,
    );

    expect(
      await screen.findByRole("button", { name: "Maak toe" }),
    ).toBeTruthy();
    view.rerender(
      <Sheet
        {...state.props}
        detent="full"
        messages={messages}
        announce={announce}
        reducedMotion
        layout={state.layout.layout}
        viewportHeight={state.layout.viewport.height}
        publishSheetTop={state.layout.publishSheetTop}
        publishSheetDetent={state.surface.publishSheetDetent}
        publishPanelEdge={state.surface.publishPanelEdge}
      />,
    );

    expect(announce).toHaveBeenCalledOnce();
  });
});

describe("Sheet brand", () => {
  function brandNode(): HTMLElement {
    const node = document.createElement("div");
    node.innerHTML = '<svg data-testid="host-brand"></svg>';
    return node;
  }

  it("draws no brand row without a brand", () => {
    mount(setup({}, { layout: "panel" }));
    expect(screen.queryByTestId("sheet-brand")).toBeNull();
  });

  it("draws the host's brand in a decorative row above the title, in both layouts", () => {
    for (const layout of ["panel", "sheet"] as const) {
      const { unmount } = mount(setup({ brand: brandNode() }, { layout }));
      const row = screen.getByTestId("sheet-brand");
      expect(row).toContainElement(screen.getByTestId("host-brand"));
      expect(row).toHaveAttribute("aria-hidden", "true");
      expect(
        row.compareDocumentPosition(screen.getByRole("heading")) &
          Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy();
      unmount();
    }
  });

  it("leaves the accessible name to the title, with nothing to focus in the brand row", () => {
    mount(setup({ brand: brandNode() }, { layout: "panel" }));
    expect(
      screen.getByRole("complementary", { name: "Map options" }),
    ).toBeInTheDocument();
    expect(
      screen.getByTestId("sheet-brand").querySelector("button, a, [tabindex]"),
    ).toBeNull();
  });

  it("marks the detent on the surface, so the stylesheet can leave the row out at peek", () => {
    mount(setup({ brand: brandNode(), detent: "peek" }));
    expect(sheet()).toHaveAttribute("data-detent", "peek");
  });
});

describe("Sheet pin card", () => {
  it("hands the parent a way to ask for the pin card, which does nothing while none is drawn", () => {
    const pinCardRef = createRef<PinCardHandle>();
    mount(setup({ pinCardRef }));
    expect(() => pinCardRef.current?.focusCard()).not.toThrow();
    expect(pinCardRef.current).not.toBeNull();
  });

  it("moves focus to the pin's card when the parent asks, after the title took it", async () => {
    const pinCardRef = createRef<PinCardHandle>();
    const state = setup({
      pinCardRef,
      body: {
        content: {
          parts: {
            pin: {
              pin: { position: { lat: 1, lng: 2 }, onClear: vi.fn() },
              dropPin: vi.fn(),
              search: new FakeSearchProvider(),
              clipboard: new FakeClipboard(),
              canCopy: true,
              canLookUp: true,
            },
          },
        },
      },
    });
    mount(state);
    drawPendingElements();
    expect(screen.getByRole("heading", { level: 2 })).toHaveFocus();
    await act(async () => pinCardRef.current?.focusCard());
    drawPendingElements();
    expect(screen.getByTestId("pin-card-heading")).toHaveFocus();
  });
});

describe("Sheet message catalogue", () => {
  it("asks for the handle and close names by key", () => {
    const { services } = mount(setup());
    expect(services.fakes.messages.calls).toEqual(
      expect.arrayContaining([
        { key: "chrome.sheet.resize", params: {} },
        { key: "chrome.sheet.close", params: {} },
      ]),
    );
  });
});
