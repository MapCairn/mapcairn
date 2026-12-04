// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import {
  announceDetent,
  computeDetentHeights,
  FakeMessageCatalogue,
} from "@mapcairn/core";
import { fireEvent, screen } from "@testing-library/react";
import {
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import { definePrivateElements } from "../../lit/elements";
import { type MountedLeaf, mountLeaf } from "../../lit/mountLeaf";
import type { PrivateElementTags } from "../../lit/privateElements";
import { elementHost } from "./Sheet.css";
import { type SheetPartProps, sheetPart } from "./sheetPart";
import type { SheetProps } from "./sheetProps";
import { createSheetWords } from "./sheetWords";

const VIEWPORT_HEIGHT = 800;
const HEIGHTS = computeDetentHeights({
  viewportHeight: VIEWPORT_HEIGHT,
  insetBottom: 0,
});

let tags: PrivateElementTags;

beforeAll(() => {
  tags = definePrivateElements();
});

/** Animation frames queued by the sheet, flushed by the test. */
let frames: FrameRequestCallback[];
let now: number;
let leaf: MountedLeaf<"sheet", SheetPartProps> | undefined;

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
  leaf?.destroy();
  leaf = undefined;
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

function flushFrames(): void {
  const queued = frames;
  frames = [];
  for (const callback of queued) {
    callback(now);
  }
}

/** The sheet's callbacks, and the catalogue and announcer it is given, as these tests hand them over. */
interface Setup {
  readonly props: SheetProps;
  readonly messages: FakeMessageCatalogue;
}

function setup(overrides: Partial<SheetProps> = {}): Setup {
  const messages = new FakeMessageCatalogue();
  return {
    messages,
    props: {
      messages,
      announce: vi.fn(),
      reducedMotion: false,
      id: "map-options-sheet",
      idPrefix: "map-options-sheet-parts",
      open: true,
      title: "Map options",
      onClose: vi.fn(),
      detent: "half",
      onDetentChange: vi.fn(),
      onModalChange: vi.fn(),
      restoreFocus: vi.fn(),
      layout: "sheet",
      viewportHeight: VIEWPORT_HEIGHT,
      publishSheetTop: vi.fn(),
      publishSheetDetent: vi.fn(),
      publishPanelEdge: vi.fn(),
      ...overrides,
    },
  };
}

/** Draws the sheet in the page as the chrome does: one set of words kept for the catalogue. */
function mount(state: Setup) {
  const wordsOf = createSheetWords();
  const partProps = (props: SheetProps): SheetPartProps => ({
    ...props,
    words: wordsOf(props.messages),
  });
  const initial = partProps(state.props);
  leaf = mountLeaf(tags, sheetPart, initial);
  document.body.append(leaf.element);
  // The element draws what it does once it is in the page, so it is set again there.
  leaf.update(initial);
  return {
    rerender(next: Partial<SheetProps>) {
      leaf?.update(partProps({ ...state.props, ...next }));
    },
  };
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

describe("sheetPart", () => {
  it("draws the sheet element under the part's class, with the id it is given", () => {
    mount(setup());

    expect(sheet().parentElement?.localName).toMatch(/^mapcairn-sheet-/);
    expect(sheet().parentElement?.className).toBe(elementHost);
    expect(sheet()).toHaveAttribute("id", "map-options-sheet");
  });

  it("takes its test id from the one given, and from its id without one", () => {
    mount(setup({ testId: "another" }));
    expect(screen.getByTestId("another")).toHaveAttribute(
      "id",
      "map-options-sheet",
    );
    leaf?.destroy();

    mount(setup());
    expect(sheet()).toHaveAttribute("id", "map-options-sheet");
  });

  it("words itself, and announces, with the catalogue and announcer it is given", () => {
    const messages = new FakeMessageCatalogue({
      overrides: { "chrome.sheet.close": "Maak toe" },
    });
    const announce = vi.fn();
    const state = setup({ messages, announce, reducedMotion: true });
    const view = mount(state);

    expect(screen.getByRole("button", { name: "Maak toe" })).toBeTruthy();
    view.rerender({ detent: "full" });

    expect(announce).toHaveBeenCalledExactlyOnceWith(announceDetent("full"));
  });

  it("asks for the handle and close names by key", () => {
    const state = setup();
    mount(state);

    expect(state.messages.calls).toEqual(
      expect.arrayContaining([
        { key: "chrome.sheet.resize", params: {} },
        { key: "chrome.sheet.close", params: {} },
      ]),
    );
  });

  it("holds nothing until it is given a body", () => {
    mount(setup());

    expect(screen.queryByTestId("sheet-content")).toBeNull();
  });

  it("follows the chrome's height, so the detents are taken from the container's", () => {
    const state = setup({ detent: "half" });
    const view = mount(state);
    const taller = computeDetentHeights({
      viewportHeight: 1000,
      insetBottom: 0,
    });

    view.rerender({ viewportHeight: 1000 });

    expect(state.props.publishSheetTop).toHaveBeenLastCalledWith(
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
      expect(state.props.publishSheetTop).toHaveBeenLastCalledWith(
        VIEWPORT_HEIGHT - HEIGHTS.half - 20,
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
      const calls = vi.mocked(state.props.publishSheetTop).mock.calls.length;
      press(handle(), 400);
      move(390);
      move(380);
      move(370);
      expect(vi.mocked(state.props.publishSheetTop).mock.calls.length).toBe(
        calls,
      );
      flushFrames();
      expect(vi.mocked(state.props.publishSheetTop).mock.calls.length).toBe(
        calls + 1,
      );
      expect(state.props.publishSheetTop).toHaveBeenLastCalledWith(
        VIEWPORT_HEIGHT - HEIGHTS.half - 30,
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
      expect(state.props.publishSheetTop).toHaveBeenLastCalledWith(
        VIEWPORT_HEIGHT - HEIGHTS.half,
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
