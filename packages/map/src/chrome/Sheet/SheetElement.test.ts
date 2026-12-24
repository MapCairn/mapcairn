// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import {
  announceDetent,
  BUILT_IN_BASEMAP_CATALOG,
  computeDetentHeights,
  createFakeServices,
  FakeClipboard,
  FakeSearchProvider,
} from "@mapcairn/core";
import { fireEvent, screen } from "@testing-library/dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  ENGLISH_MESSAGES,
  mountElement,
  unmountElements,
} from "../../elementTestUtils";
import { definePrivateElements } from "../../lit/elements";
import type { SheetParts } from "../../panels/SheetContent/sheetParts";
import type { DirectionsPanelInputs } from "../../tools/Directions/directionsPanelBinding";
import { mockRect, stubResizeObserver } from "../MapChrome/chromeTestHarness";
import { scrollFade } from "../scrollFade.css";
import {
  container as brandContainer,
  slot as brandSlot,
} from "./brandSlot.css";
import * as styles from "./Sheet.css";
import type { SheetElement } from "./SheetElement";
import { FOCUS_MARGIN_PX, tabbableIn } from "./sheetFocus";

const tags = definePrivateElements();

const VIEWPORT_HEIGHT = 800;

/** Animation frames the element asked for, run by the test. */
let frames: FrameRequestCallback[];
let now: number;
const HEIGHTS = computeDetentHeights({
  viewportHeight: VIEWPORT_HEIGHT,
  insetBottom: 0,
});
let cancelFrame: ReturnType<typeof vi.fn>;
let scrollIntoView: ReturnType<typeof vi.fn>;
const originalScroll = Element.prototype.scrollIntoView;

beforeEach(() => {
  frames = [];
  now = 1000;
  vi.spyOn(performance, "now").mockImplementation(() => now);
  cancelFrame = vi.fn();
  scrollIntoView = vi.fn();
  Element.prototype.scrollIntoView = scrollIntoView as never;
  vi.stubGlobal("requestAnimationFrame", (callback: FrameRequestCallback) => {
    frames.push(callback);
    return frames.length;
  });
  vi.stubGlobal("cancelAnimationFrame", cancelFrame);
  Element.prototype.setPointerCapture ??= () => {};
  Element.prototype.releasePointerCapture ??= () => {};
});

afterEach(() => {
  unmountElements();
  document.body.replaceChildren();
  Element.prototype.scrollIntoView = originalScroll;
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

function callbacks() {
  return {
    announce: vi.fn(),
    onClose: vi.fn(),
    onDetentChange: vi.fn(),
    onModalChange: vi.fn(),
    restoreFocus: vi.fn(),
    publishSheetTop: vi.fn(),
    publishSheetDrag: vi.fn(),
    publishSheetDetent: vi.fn(),
    publishPanelEdge: vi.fn(),
  };
}

async function mountSheet(overrides: Partial<SheetElement> = {}) {
  const calls = callbacks();
  const element = document.createElement(tags.sheet) as SheetElement;
  Object.assign(element, {
    surfaceId: "map-options-sheet",
    testId: "map-options-sheet",
    idPrefix: "sheet-1",
    open: true,
    heading: "Layers",
    layout: "sheet",
    detent: "half",
    viewportHeight: VIEWPORT_HEIGHT,
    words: { resize: "Resize panel", close: "Close" },
    messages: ENGLISH_MESSAGES,
    ...calls,
    ...overrides,
  });
  await mountElement(element);
  return { element, calls };
}

async function set(element: SheetElement, properties: Partial<SheetElement>) {
  Object.assign(element, properties);
  await element.updateComplete;
}

const surface = () => screen.getByTestId("map-options-sheet");
const handle = () => screen.getByRole("button", { name: "Resize panel" });
const close = () => screen.getByRole("button", { name: "Close" });
const title = () => screen.getByRole("heading", { level: 2 });

function key(target: Element, init: KeyboardEventInit): KeyboardEvent {
  const event = new KeyboardEvent("keydown", {
    bubbles: true,
    cancelable: true,
    ...init,
  });
  target.dispatchEvent(event);
  return event;
}

function basemapPart(): NonNullable<SheetParts["basemap"]> {
  return {
    catalog: BUILT_IN_BASEMAP_CATALOG,
    value: "liberty",
    unavailable: new Set(),
    onChange: vi.fn(),
    clearUnavailable: vi.fn(),
    projection: "flat",
    setProjection: vi.fn(),
  };
}

function pinPart(): NonNullable<SheetParts["pin"]> {
  return {
    pin: { position: { lat: 1, lng: 2 }, onClear: vi.fn() },
    dropPin: vi.fn(),
    showPin: vi.fn(),
    search: new FakeSearchProvider(),
    clipboard: new FakeClipboard(),
    canCopy: true,
    canLookUp: true,
  };
}

describe("the private sheet element", () => {
  it("is defined once, under a numbered name", () => {
    expect(tags.sheet).toMatch(/^mapcairn-sheet-\d+$/);
  });

  it("draws nothing before it has its words", async () => {
    const element = document.createElement(tags.sheet) as SheetElement;
    await mountElement(element);
    expect(element.textContent).toBe("");
    expect(element.childElementCount).toBe(0);
  });

  it("is a dialog labeled by its heading, in the light DOM, with no text but the title", async () => {
    const { element } = await mountSheet();
    const dialog = screen.getByRole("dialog", { name: "Layers" });
    expect(dialog).toBe(surface());
    expect(dialog.parentElement).toBe(element);
    expect(element.shadowRoot).toBeNull();
    expect(dialog).toHaveAttribute("id", "map-options-sheet");
    expect(dialog).toHaveAttribute("data-chrome", "sheet");
    // The map key's CSS hides the key by this pair of attributes.
    expect(dialog).toHaveAttribute("data-state", "open");
    expect(dialog).toHaveAttribute("data-detent", "half");
    expect(dialog).not.toHaveAttribute("aria-modal");
    expect(dialog).not.toHaveAttribute("inert");
    expect(dialog.className).toBe(styles.surface);
    expect(title()).toHaveAttribute("id", "sheet-1-title");
    expect(title()).toHaveAttribute("tabindex", "-1");
    expect(title()).toHaveAttribute("data-testid", "sheet-title");
    expect(screen.getByTestId("sheet-close")).toHaveAccessibleName("Close");
    // Whitespace between the tags would be text of the page.
    expect(element.textContent).toBe("Layers");
    expect(element.querySelector("[style]:not([data-chrome])")).toBeNull();
  });

  it("is a complementary region with no handle in the panel layout, and inert while closed", async () => {
    const { element } = await mountSheet({ layout: "panel", open: false });
    const panel = screen.getByRole("complementary", {
      name: "Layers",
      hidden: true,
    });
    expect(panel).toHaveAttribute("data-layout", "panel");
    expect(panel).not.toHaveAttribute("data-detent");
    expect(panel).toHaveAttribute("inert");
    expect(panel).toHaveAttribute("data-state", "closed");
    expect(
      screen.queryByRole("button", { name: "Resize panel", hidden: true }),
    ).toBeNull();
    await set(element, { open: true });
    expect(panel).not.toHaveAttribute("inert");
  });

  describe("focus on opening and on closing", () => {
    it("moves focus to the title when it first appears open", async () => {
      await mountSheet();
      expect(title()).toHaveFocus();
    });

    it("moves focus to the title as it opens, once, and leaves it where it goes after", async () => {
      const { element, calls } = await mountSheet({ open: false });
      expect(document.body).toHaveFocus();
      await set(element, { open: true });
      expect(title()).toHaveFocus();
      handle().focus();
      await set(element, { heading: "Layers 2", detent: "full" });
      expect(handle()).toHaveFocus();
      expect(calls.restoreFocus).not.toHaveBeenCalled();
    });

    it("hands focus back once after it closes, and not for a sheet that began closed", async () => {
      const { element, calls } = await mountSheet({ open: false });
      expect(calls.restoreFocus).not.toHaveBeenCalled();
      await set(element, { open: true });
      await set(element, { open: false });
      expect(calls.restoreFocus).toHaveBeenCalledOnce();
      await set(element, { heading: "Elsewhere" });
      expect(calls.restoreFocus).toHaveBeenCalledOnce();
      await set(element, { open: true });
      await set(element, { open: false });
      expect(calls.restoreFocus).toHaveBeenCalledTimes(2);
    });

    it("is a new opening when it is moved on the page while open: the title takes focus, and nothing is restored", async () => {
      const { element, calls } = await mountSheet();
      handle().focus();
      const parent = document.createElement("div");
      document.body.append(parent);
      parent.append(element);
      await element.updateComplete;
      await Promise.resolve();
      expect(calls.restoreFocus).not.toHaveBeenCalled();
      expect(title()).toHaveFocus();
    });

    it("restores nothing when it is added again closed after it left open", async () => {
      const { element, calls } = await mountSheet();
      element.remove();
      element.open = false;
      document.body.append(element);
      await element.updateComplete;
      await Promise.resolve();
      expect(calls.restoreFocus).not.toHaveBeenCalled();
      expect(document.body).toHaveFocus();
    });

    it("asks the content for its section again when it is added again open, as a new sheet does", async () => {
      const body = {
        content: {
          parts: { basemap: basemapPart() },
          section: "basemap" as const,
        },
      };
      const { element } = await mountSheet({ body });
      await element.updateComplete;
      element.remove();
      scrollIntoView.mockClear();
      document.body.append(element);
      await element.updateComplete;
      await vi.waitFor(() => expect(scrollIntoView).toHaveBeenCalledOnce());
      expect(title()).toHaveFocus();
    });

    it("announces no detent it was away for when it is added again", async () => {
      const { element, calls } = await mountSheet({ detent: "half" });
      element.remove();
      element.detent = "full";
      document.body.append(element);
      await element.updateComplete;
      expect(calls.announce).not.toHaveBeenCalled();
    });

    describe("restoring after it closes", () => {
      it("waits until the commit that closed it is over: not at once, and then once", async () => {
        const { element, calls } = await mountSheet();
        element.open = false;
        element.flush();
        expect(calls.restoreFocus).not.toHaveBeenCalled();
        await Promise.resolve();
        expect(calls.restoreFocus).toHaveBeenCalledOnce();
      });

      it("finds a control that came back in the same commit, which is on the page and can take focus", async () => {
        const { element, calls } = await mountSheet();
        const returned = document.createElement("button");
        returned.id = "returned";
        calls.restoreFocus.mockImplementation(() => {
          document.getElementById("returned")?.focus();
        });
        element.open = false;
        element.flush();
        // What else the page draws in the commit that closes the sheet.
        document.body.append(returned);
        await Promise.resolve();
        expect(returned).toHaveFocus();
        returned.remove();
      });

      it("does not restore for a sheet that was opened again before the commit was over", async () => {
        const { element, calls } = await mountSheet();
        element.open = false;
        element.flush();
        element.open = true;
        element.flush();
        await Promise.resolve();
        expect(calls.restoreFocus).not.toHaveBeenCalled();
        expect(title()).toHaveFocus();
      });

      it("does not restore for a sheet that left the page before the commit was over", async () => {
        const { element, calls } = await mountSheet();
        element.open = false;
        element.flush();
        element.remove();
        await Promise.resolve();
        expect(calls.restoreFocus).not.toHaveBeenCalled();
      });
    });
  });

  describe("Escape", () => {
    it("closes, and stops the key's default, from the title and from a control inside", async () => {
      const { calls } = await mountSheet();
      for (const target of [title(), close(), handle()]) {
        const event = key(target, { key: "Escape" });
        expect(event.defaultPrevented).toBe(true);
      }
      expect(calls.onClose).toHaveBeenCalledTimes(3);
    });

    it("does nothing while the sheet is closed, and leaves the key to the page", async () => {
      const { calls } = await mountSheet({ open: false });
      const event = key(surface(), { key: "Escape" });
      expect(event.defaultPrevented).toBe(false);
      expect(calls.onClose).not.toHaveBeenCalled();
    });

    it("leaves an Escape that an input method is handling to it", async () => {
      const { calls } = await mountSheet();
      for (const init of [{ isComposing: true }, { keyCode: 229 }]) {
        const event = key(title(), { key: "Escape", ...init });
        expect(event.defaultPrevented).toBe(false);
      }
      expect(calls.onClose).not.toHaveBeenCalled();
    });

    it("leaves other keys alone", async () => {
      const { calls } = await mountSheet();
      expect(key(title(), { key: "a" }).defaultPrevented).toBe(false);
      expect(key(title(), { key: "Enter" }).defaultPrevented).toBe(false);
      expect(calls.onClose).not.toHaveBeenCalled();
    });

    it("is also what the Close button does", async () => {
      const { calls } = await mountSheet();
      fireEvent.click(close());
      expect(calls.onClose).toHaveBeenCalledOnce();
    });
  });

  describe("the focus trap at the full detent", () => {
    it("is modal: aria-modal, one report, and a sentinel at each end", async () => {
      const { element, calls } = await mountSheet({ detent: "full" });
      expect(surface()).toHaveAttribute("aria-modal", "true");
      expect(calls.onModalChange).toHaveBeenCalledOnce();
      expect(calls.onModalChange).toHaveBeenLastCalledWith(true);
      const sentinels = surface().querySelectorAll<HTMLElement>(
        "[data-focus-sentinel]",
      );
      expect(sentinels).toHaveLength(2);
      expect(surface().firstElementChild).toBe(sentinels[0]);
      expect(surface().lastElementChild).toBe(sentinels[1]);
      expect([...sentinels].map((found) => found.tabIndex)).toEqual([0, 0]);
      expect(element.querySelector("[data-focus-sentinel] *")).toBeNull();
    });

    it("wraps Tab from the last control to the first, and Shift+Tab back, stopping the key's default", async () => {
      await mountSheet({ detent: "full" });
      const order = tabbableIn(surface());
      expect(order).toEqual([handle(), close()]);
      close().focus();
      expect(key(close(), { key: "Tab" }).defaultPrevented).toBe(true);
      expect(handle()).toHaveFocus();
      expect(
        key(handle(), { key: "Tab", shiftKey: true }).defaultPrevented,
      ).toBe(true);
      expect(close()).toHaveFocus();
    });

    it("leaves Tab from the title, which is between two controls, to the browser", async () => {
      await mountSheet({ detent: "full" });
      for (const shiftKey of [false, true]) {
        title().focus();
        expect(key(title(), { key: "Tab", shiftKey }).defaultPrevented).toBe(
          false,
        );
        expect(title()).toHaveFocus();
      }
    });

    it("leaves Tab inside the range to the browser", async () => {
      await mountSheet({ detent: "full" });
      handle().focus();
      expect(key(handle(), { key: "Tab" }).defaultPrevented).toBe(false);
      close().focus();
      expect(
        key(close(), { key: "Tab", shiftKey: true }).defaultPrevented,
      ).toBe(false);
    });

    it("hands focus round when a browser that skips buttons lands on a sentinel", async () => {
      await mountSheet({ detent: "full" });
      const [start, end] = surface().querySelectorAll<HTMLElement>(
        "[data-focus-sentinel]",
      );
      end?.focus();
      expect(handle()).toHaveFocus();
      start?.focus();
      expect(close()).toHaveFocus();
    });

    it("is not modal below full, in the panel layout, or while closed, and loops nothing then", async () => {
      const { element, calls } = await mountSheet({ detent: "half" });
      expect(calls.onModalChange).toHaveBeenLastCalledWith(false);
      close().focus();
      expect(key(close(), { key: "Tab" }).defaultPrevented).toBe(false);
      expect(surface().querySelector("[data-focus-sentinel]")).toBeNull();
      await set(element, { detent: "full", layout: "panel" });
      expect(surface()).not.toHaveAttribute("aria-modal");
      expect(surface().querySelector("[data-focus-sentinel]")).toBeNull();
      await set(element, { layout: "sheet", open: false });
      expect(surface()).not.toHaveAttribute("aria-modal");
      expect(calls.onModalChange).toHaveBeenLastCalledWith(false);
    });

    it("reports a change of modality, and only a change", async () => {
      const { element, calls } = await mountSheet({ detent: "half" });
      await set(element, { heading: "again" });
      expect(calls.onModalChange).toHaveBeenCalledOnce();
      await set(element, { detent: "full" });
      expect(calls.onModalChange).toHaveBeenLastCalledWith(true);
      await set(element, { detent: "half" });
      expect(calls.onModalChange).toHaveBeenLastCalledWith(false);
      expect(calls.onModalChange).toHaveBeenCalledTimes(3);
    });
  });

  describe("detents", () => {
    it("announces a change while open, but not the detent it opened at", async () => {
      const { element, calls } = await mountSheet({ detent: "half" });
      expect(calls.announce).not.toHaveBeenCalled();
      await set(element, { detent: "full" });
      expect(calls.announce).toHaveBeenCalledExactlyOnceWith(
        announceDetent("full"),
      );
    });

    it("announces nothing while closed or in the panel layout, and starts afresh when it opens", async () => {
      const { element, calls } = await mountSheet({ detent: "half" });
      await set(element, { open: false, detent: "peek" });
      await set(element, { open: true });
      await set(element, { layout: "panel", detent: "full" });
      await set(element, { layout: "sheet", detent: "half" });
      expect(calls.announce).not.toHaveBeenCalled();
    });

    it("cycles with the handle and steps with the arrow keys", async () => {
      const { calls } = await mountSheet({ detent: "half" });
      fireEvent.click(handle());
      expect(calls.onDetentChange).toHaveBeenLastCalledWith("full");
      const up = key(handle(), { key: "ArrowUp" });
      expect(up.defaultPrevented).toBe(true);
      expect(calls.onDetentChange).toHaveBeenLastCalledWith("full");
      key(handle(), { key: "ArrowDown" });
      expect(calls.onDetentChange).toHaveBeenLastCalledWith("peek");
      expect(key(handle(), { key: "Home" }).defaultPrevented).toBe(false);
      expect(calls.onDetentChange).toHaveBeenCalledTimes(3);
    });
  });

  describe("what it publishes", () => {
    it("publishes the top edge and the detent when open in the sheet layout", async () => {
      const { calls } = await mountSheet({ detent: "half" });
      const top = calls.publishSheetTop.mock.lastCall?.[0] as number;
      expect(top).toBeGreaterThan(0);
      expect(top).toBeLessThan(VIEWPORT_HEIGHT);
      expect(calls.publishSheetDetent).toHaveBeenLastCalledWith("half");
      expect(calls.publishPanelEdge).toHaveBeenLastCalledWith(null);
    });

    it("publishes again only when something it depends on changes", async () => {
      const { element, calls } = await mountSheet({ detent: "half" });
      const count = calls.publishSheetTop.mock.calls.length;
      await set(element, { heading: "Another title" });
      expect(calls.publishSheetTop.mock.calls.length).toBe(count);
      await set(element, { detent: "peek" });
      expect(calls.publishSheetTop.mock.calls.length).toBe(count + 1);
      expect(calls.publishSheetDetent).toHaveBeenLastCalledWith("peek");
      await set(element, { viewportHeight: 600 });
      expect(calls.publishSheetTop.mock.calls.length).toBe(count + 2);
    });

    it("clears them when it closes and when it takes the panel layout", async () => {
      const { element, calls } = await mountSheet();
      await set(element, { open: false });
      expect(calls.publishSheetTop).toHaveBeenLastCalledWith(null);
      expect(calls.publishSheetDetent).toHaveBeenLastCalledWith(null);
      await set(element, { open: true });
      expect(calls.publishSheetDetent).toHaveBeenLastCalledWith("half");
      await set(element, { layout: "panel" });
      expect(calls.publishSheetTop).toHaveBeenLastCalledWith(null);
      expect(calls.publishSheetDetent).toHaveBeenLastCalledWith(null);
    });

    it("sizes and places the sheet for the detent, with CSSOM and no style attribute", async () => {
      const { element } = await mountSheet({ detent: "half" });
      const full = surface().style.getPropertyValue("--sheet-full-height");
      const half = surface().style.getPropertyValue("--sheet-offset");
      expect(full).toMatch(/^\d+(\.\d+)?px$/);
      await set(element, { detent: "full" });
      expect(surface().style.getPropertyValue("--sheet-offset")).toBe("0px");
      expect(half).not.toBe("0px");
    });

    describe("the fade at the edge that has more behind it", () => {
      it("is on the content, so the title row has no hard edge over scrolled content", async () => {
        await mountSheet({ detent: "full" });

        expect(screen.getByTestId("sheet-scroll")).toHaveClass(scrollFade);
      });

      it("keeps data-scroll-more in the side panel too, so its content fades under the title", async () => {
        await mountSheet({ layout: "panel" });
        const content = screen.getByTestId("sheet-scroll");
        for (const [name, value] of Object.entries({
          scrollTop: 40,
          clientHeight: 400,
          scrollHeight: 1000,
        })) {
          Object.defineProperty(content, name, { value, configurable: true });
        }

        content.dispatchEvent(new Event("scroll"));

        expect(content.dataset.scrollMore).toBe("both");
      });
    });

    describe("the cue that there is more below", () => {
      /** The content, laid out as a half-height sheet lays it out: 420 px of end padding, 388 px of it the part below the screen. */
      async function withContent(scrollTop: number) {
        const mounted = await mountSheet({ detent: "half" });
        const content = screen.getByTestId("sheet-scroll");
        content.style.paddingBottom = "420px";
        for (const [name, value] of Object.entries({
          scrollTop,
          clientHeight: 788,
          scrollHeight: 1000,
        })) {
          Object.defineProperty(content, name, {
            value,
            configurable: true,
          });
        }
        content.dispatchEvent(new Event("scroll"));
        return { ...mounted, content };
      }

      it("is drawn right after the content, hidden from assistive technology", async () => {
        await mountSheet();
        const cue = screen.getByTestId("sheet-more");
        expect(cue.getAttribute("aria-hidden")).toBe("true");
        expect(cue.previousElementSibling).toBe(
          screen.getByTestId("sheet-scroll"),
        );
      });

      it("says more below while the end of the content is under the screen's edge", async () => {
        const { content } = await withContent(0);
        expect(content.dataset.scrollMore).toBe("below");
      });

      it("says the end is in sight once the screen shows it, though the padding goes on", async () => {
        const { content } = await withContent(300);
        expect(content.dataset.scrollMore).toBe("above");
      });
    });

    describe("a control that takes focus below the fold", () => {
      /** A control laid out at `top`, in a scroller 600 px tall from the top, as the sheet lays it out. */
      async function withControlAt(top: number, detent: "half" | "full") {
        const mounted = await mountSheet({ detent });
        const scroller = screen.getByTestId("sheet-scroll");
        const control = document.createElement("button");
        scroller.append(control);
        mockRect(scroller, { left: 0, top: 0, width: 300, height: 600 });
        mockRect(control, { left: 0, top, width: 100, height: 40 });
        const offset = Number.parseFloat(
          surface().style.getPropertyValue("--sheet-offset"),
        );
        return { ...mounted, scroller, control, offset };
      }

      it("is scrolled up into sight at the half detent, to the visible foot less a margin", async () => {
        const { scroller, control, offset } = await withControlAt(560, "half");
        expect(offset).toBeGreaterThan(0);

        control.focus();

        expect(scroller.scrollTop).toBe(offset + FOCUS_MARGIN_PX);
      });

      it("is left where it is when it already shows at the half detent", async () => {
        const { scroller, control } = await withControlAt(100, "half");

        control.focus();

        expect(scroller.scrollTop).toBe(0);
      });

      it("is left where it is at the full detent, where nothing is off screen", async () => {
        const { scroller, control } = await withControlAt(590, "full");

        control.focus();

        expect(scroller.scrollTop).toBe(0);
      });

      it("is left where it is in the side panel layout", async () => {
        const mounted = await mountSheet({ layout: "panel" });
        const scroller = screen.getByTestId("sheet-scroll");
        const control = document.createElement("button");
        scroller.append(control);
        mockRect(scroller, { left: 0, top: 0, width: 300, height: 600 });
        mockRect(control, { left: 0, top: 590, width: 100, height: 40 });
        expect(mounted.element.layout).toBe("panel");

        control.focus();

        expect(scroller.scrollTop).toBe(0);
      });

      it("is left where it is when a press or a tap focused it, so a press cannot slide it away", async () => {
        const { scroller, control } = await withControlAt(500, "half");
        vi.spyOn(control, "matches").mockReturnValue(false);

        control.focus();

        expect(scroller.scrollTop).toBe(0);
      });
    });

    it("hands the current values to a callback it is given later, as a new one asks", async () => {
      const { element, calls } = await mountSheet({ detent: "full" });
      const top = calls.publishSheetTop.mock.lastCall?.[0];
      const publishSheetTop = vi.fn();
      const publishSheetDetent = vi.fn();
      const onModalChange = vi.fn();
      Object.assign(element, {
        publishSheetTop,
        publishSheetDetent,
        onModalChange,
      });
      element.requestUpdate();
      await element.updateComplete;
      expect(publishSheetTop).toHaveBeenCalledExactlyOnceWith(top);
      expect(publishSheetDetent).toHaveBeenCalledExactlyOnceWith("full");
      expect(onModalChange).toHaveBeenCalledExactlyOnceWith(true);
      element.requestUpdate();
      await element.updateComplete;
      expect(publishSheetTop).toHaveBeenCalledOnce();
      expect(onModalChange).toHaveBeenCalledOnce();
    });

    it("lets go of everything when it leaves the page, and takes it up when it returns", async () => {
      const { element, calls } = await mountSheet({ detent: "half" });
      element.remove();
      expect(calls.publishSheetTop).toHaveBeenLastCalledWith(null);
      expect(calls.publishSheetDetent).toHaveBeenLastCalledWith(null);
      expect(calls.publishPanelEdge).toHaveBeenLastCalledWith(null);
      calls.publishSheetTop.mockClear();
      document.body.append(element);
      await element.updateComplete;
      expect(calls.publishSheetTop).toHaveBeenCalledOnce();
      expect(calls.publishSheetTop.mock.lastCall?.[0]).toBeGreaterThan(0);
      expect(calls.publishSheetDetent).toHaveBeenLastCalledWith("half");
    });
  });

  describe("the panel's edge", () => {
    /** What the panel watches: its surface for the edge, and its content for the fade. */
    const PANEL_OBSERVERS = 2;

    it("publishes the far edge and again on a resize, and clears it when the sheet closes", async () => {
      const observers = stubResizeObserver();
      const { element, calls } = await mountSheet({ layout: "panel" });
      expect(calls.publishPanelEdge).toHaveBeenLastCalledWith(0);
      Object.defineProperty(surface(), "offsetLeft", { value: 12 });
      Object.defineProperty(surface(), "offsetWidth", { value: 360 });
      observers.trigger();
      expect(calls.publishPanelEdge).toHaveBeenLastCalledWith(372);
      await set(element, { open: false });
      expect(calls.publishPanelEdge).toHaveBeenLastCalledWith(null);
      expect(observers.active).toBe(0);
    });

    it("watches one node at a time, as it opens and closes again", async () => {
      const observers = stubResizeObserver();
      const { element } = await mountSheet({ layout: "panel" });
      expect(observers.active).toBe(PANEL_OBSERVERS);
      expect(observers.isObserved(surface())).toBe(true);
      await set(element, { open: false });
      expect(observers.active).toBe(0);
      await set(element, { open: true });
      expect(observers.active).toBe(PANEL_OBSERVERS);
      await set(element, { heading: "Updated" });
      expect(observers.active).toBe(PANEL_OBSERVERS);
      await set(element, { layout: "sheet" });
      // The sheet layout watches its content for the cue, not the surface's edge.
      expect(observers.isObserved(surface())).toBe(false);
      expect(observers.active).toBe(1);
    });

    it("watches the new node when the surface is replaced, and lets the old one go", async () => {
      const observers = stubResizeObserver();
      const { element, calls } = await mountSheet({ layout: "panel" });
      const old = surface();
      const replacement = old.cloneNode(true) as HTMLElement;
      Object.defineProperty(replacement, "offsetLeft", { value: 20 });
      Object.defineProperty(replacement, "offsetWidth", { value: 300 });
      old.replaceWith(replacement);
      await set(element, { heading: "Another title" });
      expect(observers.active).toBe(PANEL_OBSERVERS);
      expect(observers.isObserved(old)).toBe(false);
      expect(observers.isObserved(replacement)).toBe(true);
      expect(calls.publishPanelEdge).toHaveBeenLastCalledWith(320);
    });

    it("stops watching when it leaves the page, and watches again when it returns", async () => {
      const observers = stubResizeObserver();
      const { element, calls } = await mountSheet({ layout: "panel" });
      element.remove();
      expect(observers.active).toBe(0);
      expect(calls.publishPanelEdge).toHaveBeenLastCalledWith(null);
      document.body.append(element);
      await element.updateComplete;
      expect(observers.active).toBe(PANEL_OBSERVERS);
    });

    it("publishes once and watches nothing where there is no ResizeObserver", async () => {
      vi.stubGlobal("ResizeObserver", undefined);
      const { calls } = await mountSheet({ layout: "panel" });
      expect(calls.publishPanelEdge).toHaveBeenLastCalledWith(0);
    });
  });

  describe("a drag", () => {
    function press(target: Element, clientY: number) {
      fireEvent.pointerDown(target, {
        pointerId: 1,
        button: 0,
        clientY,
        pointerType: "touch",
      });
    }

    it("reads the content's scroll state when the drag ends, not on every frame of it", async () => {
      await mountSheet({ detent: "half" });
      // The frames that placing the sheet asked for.
      for (let round = 0; round < 3; round += 1) {
        for (const frame of frames.splice(0)) {
          frame(0);
        }
      }
      const content = screen.getByTestId("sheet-scroll");
      let reads = 0;
      Object.defineProperty(content, "scrollHeight", {
        configurable: true,
        get: () => {
          reads += 1;
          return 1000;
        },
      });
      press(handle(), 400);
      for (const clientY of [390, 380, 370]) {
        fireEvent.pointerMove(handle(), { pointerId: 1, clientY });
        for (const frame of frames.splice(0)) {
          frame(0);
        }
      }
      expect(reads).toBe(0);
      fireEvent.pointerUp(handle(), { pointerId: 1, clientY: 370 });
      for (let round = 0; round < 3; round += 1) {
        for (const frame of frames.splice(0)) {
          frame(0);
        }
      }
      expect(reads).toBeGreaterThan(0);
    });

    it("publishes its top once a frame, and a frame the sheet's leaving canceled publishes nothing", async () => {
      const { element, calls } = await mountSheet({ detent: "half" });
      // The frames that placing the sheet asked for.
      for (let round = 0; round < 3; round += 1) {
        for (const frame of frames.splice(0)) {
          frame(0);
        }
      }
      press(handle(), 400);
      fireEvent.pointerMove(handle(), { pointerId: 1, clientY: 360 });
      expect(frames).toHaveLength(1);
      const published = calls.publishSheetTop.mock.calls.length;
      element.remove();
      expect(cancelFrame).toHaveBeenCalledExactlyOnceWith(1);
      // Leaving clears the edge once, and the frame that was canceled adds nothing.
      expect(calls.publishSheetTop.mock.calls.length).toBe(published + 1);
      expect(calls.publishSheetTop).toHaveBeenLastCalledWith(null);
      for (const frame of frames) {
        frame(0);
      }
      expect(calls.publishSheetTop.mock.calls.length).toBe(published + 1);
    });

    it("ends the drag of a sheet that closes while it is held, and puts the sheet back at its detent", async () => {
      const { element, calls } = await mountSheet({ detent: "half" });
      for (let round = 0; round < 3; round += 1) {
        for (const frame of frames.splice(0)) {
          frame(0);
        }
      }
      const resting = surface().style.getPropertyValue("--sheet-offset");
      press(handle(), 400);
      fireEvent.pointerMove(handle(), { pointerId: 1, clientY: 360 });
      expect(surface().style.getPropertyValue("--sheet-offset")).not.toBe(
        resting,
      );
      await set(element, { open: false });
      for (const frame of frames.splice(0)) {
        frame(0);
      }
      fireEvent.pointerMove(handle(), { pointerId: 1, clientY: 340 });
      for (const frame of frames.splice(0)) {
        frame(0);
      }
      fireEvent.pointerUp(handle(), { pointerId: 1, clientY: 340 });
      fireEvent.pointerCancel(handle(), { pointerId: 1 });

      expect(surface()).not.toHaveAttribute("data-dragging");
      expect(calls.publishSheetDrag).not.toHaveBeenCalled();
      expect(calls.publishSheetTop).toHaveBeenLastCalledWith(null);
      expect(calls.onDetentChange).not.toHaveBeenCalled();

      await set(element, { open: true });
      expect(surface().style.getPropertyValue("--sheet-offset")).toBe(resting);
      press(handle(), 400);
      expect(surface()).toHaveAttribute("data-dragging", "true");
    });

    it("ends the drag when the layout leaves the sheet layout while it is held", async () => {
      const { element, calls } = await mountSheet({ detent: "half" });
      for (let round = 0; round < 3; round += 1) {
        for (const frame of frames.splice(0)) {
          frame(0);
        }
      }
      const grip = handle();
      press(grip, 400);
      fireEvent.pointerMove(grip, { pointerId: 1, clientY: 360 });
      await set(element, { layout: "panel" });
      for (const frame of frames.splice(0)) {
        frame(0);
      }
      fireEvent.pointerUp(grip, { pointerId: 1, clientY: 360 });

      expect(surface()).not.toHaveAttribute("data-dragging");
      expect(calls.publishSheetDrag).not.toHaveBeenCalled();
      expect(calls.onDetentChange).not.toHaveBeenCalled();
    });

    it("is over when the sheet leaves the page: it is not left dragging, and a press that follows starts a new one", async () => {
      const { element } = await mountSheet({ detent: "half" });
      press(handle(), 400);
      fireEvent.pointerMove(handle(), { pointerId: 1, clientY: 360 });
      expect(surface()).toHaveAttribute("data-dragging", "true");
      element.remove();
      document.body.append(element);
      await element.updateComplete;
      expect(surface()).not.toHaveAttribute("data-dragging");
      press(handle(), 400);
      expect(surface()).toHaveAttribute("data-dragging", "true");
    });

    it("keeps the sheet where the drag put it while other things change", async () => {
      const { element } = await mountSheet({ detent: "half" });
      press(handle(), 400);
      fireEvent.pointerMove(handle(), { pointerId: 1, clientY: 380 });
      const dragged = surface().style.getPropertyValue("--sheet-offset");
      await set(element, { heading: "Another title" });
      expect(surface().style.getPropertyValue("--sheet-offset")).toBe(dragged);
    });

    describe("when it ends", () => {
      const offset = () =>
        Number.parseFloat(surface().style.getPropertyValue("--sheet-offset"));
      function move(clientY: number, after = 16) {
        now += after;
        fireEvent.pointerMove(handle(), { pointerId: 1, clientY });
      }
      function release(clientY: number) {
        fireEvent.pointerUp(handle(), { pointerId: 1, clientY });
      }

      it("snaps to the detent the sheet was left nearest, publishes it and reports it", async () => {
        const { calls } = await mountSheet({ detent: "half" });
        press(handle(), 400);
        move(120, 400);
        release(120);
        expect(surface()).not.toHaveAttribute("data-dragging");
        expect(offset()).toBe(0);
        expect(calls.publishSheetTop).toHaveBeenLastCalledWith(
          VIEWPORT_HEIGHT - HEIGHTS.full,
        );
        expect(calls.onDetentChange).toHaveBeenCalledExactlyOnceWith("full");
      });

      it("takes a fast flick as a fling to the next detent in its direction", async () => {
        const { calls } = await mountSheet({ detent: "half" });
        press(handle(), 400);
        move(420, 10);
        move(460, 10);
        release(460);
        expect(calls.onDetentChange).toHaveBeenCalledExactlyOnceWith("peek");
        expect(offset()).toBe(HEIGHTS.full - HEIGHTS.peek);
      });

      it("reports nothing and settles back when the drag ends where it began", async () => {
        const { calls } = await mountSheet({ detent: "half" });
        press(handle(), 400);
        move(300, 500);
        move(400, 500);
        release(400);
        expect(calls.onDetentChange).not.toHaveBeenCalled();
        expect(offset()).toBe(HEIGHTS.full - HEIGHTS.half);
      });

      it("counts a press that moved 4 px as a tap, and one that moved 5 px as a drag", async () => {
        const tap = await mountSheet({ detent: "half" });
        press(handle(), 400);
        move(396);
        release(396);
        // A tap: it cycles with the click that follows, and the top goes back.
        fireEvent.click(handle(), { detail: 1 });
        expect(tap.calls.onDetentChange).toHaveBeenCalledExactlyOnceWith(
          "full",
        );
        expect(tap.calls.publishSheetTop).toHaveBeenCalledWith(
          VIEWPORT_HEIGHT - HEIGHTS.half,
        );
        unmountElements();

        const drag = await mountSheet({ detent: "half" });
        press(handle(), 400);
        move(395);
        release(395);
        // A drag: the click that follows it is not a tap.
        fireEvent.click(handle(), { detail: 1 });
        expect(drag.calls.onDetentChange).not.toHaveBeenCalled();
      });

      it("settles back on its detent when the pointer is canceled, reporting nothing", async () => {
        const { calls } = await mountSheet({ detent: "half" });
        press(handle(), 400);
        move(200, 300);
        fireEvent.pointerCancel(handle(), { pointerId: 1 });
        expect(surface()).not.toHaveAttribute("data-dragging");
        expect(offset()).toBe(HEIGHTS.full - HEIGHTS.half);
        expect(calls.publishSheetTop).toHaveBeenLastCalledWith(
          VIEWPORT_HEIGHT - HEIGHTS.half,
        );
        expect(calls.onDetentChange).not.toHaveBeenCalled();
      });

      it("settles back when the pointer capture is lost, and ignores another pointer's loss and a loss after a release", async () => {
        const { calls } = await mountSheet({ detent: "half" });
        press(handle(), 400);
        move(300, 100);
        fireEvent.lostPointerCapture(handle(), { pointerId: 2 });
        expect(surface()).toHaveAttribute("data-dragging", "true");
        fireEvent.lostPointerCapture(handle(), { pointerId: 1 });
        expect(surface()).not.toHaveAttribute("data-dragging");
        expect(offset()).toBe(HEIGHTS.full - HEIGHTS.half);
        fireEvent.lostPointerCapture(handle(), { pointerId: 1 });
        release(300);
        expect(calls.onDetentChange).not.toHaveBeenCalled();
      });

      it("does not take the click after a drag from the handle for a tap, and still cycles from the keyboard", async () => {
        const { calls } = await mountSheet({ detent: "half" });
        press(handle(), 400);
        move(430, 16);
        release(430);
        expect(calls.onDetentChange).toHaveBeenCalledExactlyOnceWith("peek");
        fireEvent.click(handle(), { detail: 1 });
        expect(calls.onDetentChange).toHaveBeenCalledTimes(1);
        fireEvent.click(handle(), { detail: 0 });
        expect(calls.onDetentChange).toHaveBeenCalledTimes(2);
      });

      it("leaves the handle's click alone after a drag from the title, which is not followed by one", async () => {
        const { calls } = await mountSheet({ detent: "half" });
        press(title(), 400);
        move(430, 16);
        fireEvent.pointerUp(title(), { pointerId: 1, clientY: 430 });
        expect(calls.onDetentChange).toHaveBeenCalledTimes(1);
        fireEvent.click(handle(), { detail: 1 });
        expect(calls.onDetentChange).toHaveBeenCalledTimes(2);
      });

      it("announces the detent the sheet takes after a drag, once the parent hands it back", async () => {
        const { element, calls } = await mountSheet({ detent: "half" });
        press(handle(), 400);
        move(120, 400);
        release(120);
        expect(calls.announce).not.toHaveBeenCalled();
        await set(element, { detent: "full" });
        expect(calls.announce).toHaveBeenCalledExactlyOnceWith(
          announceDetent("full"),
        );
      });

      it("ignores a drag in the panel layout, and a press of a mouse's secondary button", async () => {
        const panel = await mountSheet({ layout: "panel" });
        fireEvent.pointerDown(title(), {
          pointerId: 1,
          button: 0,
          clientY: 400,
          pointerType: "touch",
        });
        expect(surface()).not.toHaveAttribute("data-dragging");
        unmountElements();
        const sheet = await mountSheet({ detent: "half" });
        fireEvent.pointerDown(handle(), {
          pointerId: 1,
          button: 2,
          clientY: 400,
          pointerType: "mouse",
        });
        expect(surface()).not.toHaveAttribute("data-dragging");
        expect(panel.calls.onDetentChange).not.toHaveBeenCalled();
        expect(sheet.calls.onDetentChange).not.toHaveBeenCalled();
      });
    });
  });

  describe("the brand", () => {
    function brandNode(content?: string): HTMLElement {
      const node = document.createElement("div");
      if (content !== undefined) {
        node.innerHTML = content;
      }
      return node;
    }
    const mark = '<svg data-testid="host-brand"></svg>';
    const mountPanel = (overrides: Partial<SheetElement>) =>
      mountSheet({ layout: "panel", ...overrides });

    it("draws no row for a container with nothing to see", async () => {
      await mountPanel({ brand: brandNode(" ") });
      expect(screen.queryByTestId("sheet-brand")).toBeNull();
    });

    it("shows the row in the side panel only, and lets it go and takes it back as the layout changes", async () => {
      const node = brandNode(mark);
      const { element } = await mountSheet({ brand: node });
      expect(screen.queryByTestId("sheet-brand")).toBeNull();
      expect(node.parentElement).toBeNull();

      await set(element, { layout: "panel" });
      expect(screen.getByTestId("sheet-brand")).toContainElement(node);

      await set(element, { layout: "sheet" });
      expect(screen.queryByTestId("sheet-brand")).toBeNull();
      expect(node.parentElement).toBeNull();
    });

    it("draws the container in a decorative row above the title, with nothing in it to focus", async () => {
      const node = brandNode(mark);
      await mountPanel({ brand: node });
      const row = screen.getByTestId("sheet-brand");
      expect(row).toHaveAttribute("aria-hidden", "true");
      expect(row.firstElementChild).toHaveAttribute("inert");
      expect(row.firstElementChild?.className).toBe(brandSlot);
      expect(row).toContainElement(node);
      expect(node.parentElement).toBe(row.firstElementChild);
      expect(node).toHaveClass(brandContainer);
      expect(
        row.compareDocumentPosition(title()) & Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy();
      expect(row.querySelector("button, a, [tabindex]")).toBeNull();
    });

    it("draws the row when the host fills the container later, and takes it away when it empties it", async () => {
      const node = brandNode();
      const { element } = await mountPanel({ brand: node });
      expect(screen.queryByTestId("sheet-brand")).toBeNull();
      node.innerHTML = mark;
      await vi.waitFor(() =>
        expect(screen.getByTestId("sheet-brand")).toContainElement(node),
      );
      await element.updateComplete;
      node.replaceChildren();
      await vi.waitFor(() =>
        expect(screen.queryByTestId("sheet-brand")).toBeNull(),
      );
      expect(node.parentElement).toBeNull();
      expect(node).not.toHaveClass(brandContainer);
    });

    it("releases the old container and places the new one when the brand is replaced", async () => {
      const first = brandNode(mark);
      const { element } = await mountPanel({ brand: first });
      const second = brandNode("<b>New</b>");
      await set(element, { brand: second });
      expect(first.parentElement).toBeNull();
      expect(first).not.toHaveClass(brandContainer);
      expect(screen.getByTestId("sheet-brand")).toContainElement(second);
      expect(second).toHaveClass(brandContainer);
      // The first is no longer watched: filling it changes nothing.
      first.append("text");
      await Promise.resolve();
      expect(element.isUpdatePending).toBe(false);
    });

    it("takes the brand away when it is dropped", async () => {
      const node = brandNode(mark);
      const { element } = await mountPanel({ brand: node });
      await set(element, { brand: undefined });
      expect(screen.queryByTestId("sheet-brand")).toBeNull();
      expect(node.parentElement).toBeNull();
    });

    it("stops watching the container and leaves what the host put in it when the sheet leaves the page", async () => {
      const node = brandNode(mark);
      const { element } = await mountPanel({ brand: node });
      const disconnect = vi.spyOn(MutationObserver.prototype, "disconnect");
      element.remove();
      expect(disconnect).toHaveBeenCalled();
      expect(node.parentElement).toBeNull();
      expect(node).not.toHaveClass(brandContainer);
      expect(node.querySelector("[data-testid=host-brand]")).not.toBeNull();
      node.append("text");
      await Promise.resolve();
      expect(element.isUpdatePending).toBe(false);
      document.body.append(element);
      await element.updateComplete;
      expect(screen.getByTestId("sheet-brand")).toContainElement(node);
    });
  });

  describe("what it holds", () => {
    function contentBody(section?: "basemap" | "pin") {
      return {
        content: { parts: { basemap: basemapPart(), pin: pinPart() }, section },
      };
    }
    const sectionHeading = (name: string) =>
      screen.getByRole("heading", { level: 3, name });

    it("holds nothing without a body, and draws the content a body gives", async () => {
      const { element } = await mountSheet({ body: null });
      expect(screen.queryByTestId("sheet-content")).toBeNull();
      await set(element, { body: contentBody() });
      expect(screen.getByTestId("sheet-content")).toBeInTheDocument();
      expect(screen.getByTestId("map-style-toggle")).toHaveTextContent(
        "Map style",
      );
      await set(element, { body: null });
      expect(screen.queryByTestId("sheet-content")).toBeNull();
    });

    it("draws the Directions panel for a body that has one, and drops it for another", async () => {
      const { element } = await mountSheet({ body: contentBody() });
      const directions = {
        directions: {
          stops: [],
          mode: "drive",
          state: { status: "idle" },
          canAddStop: true,
          addStop: vi.fn(),
          removeStop: vi.fn(),
          moveStop: vi.fn(),
          setMode: vi.fn(),
          requestRoute: vi.fn(),
          requestArea: vi.fn(),
          retry: vi.fn(),
          cancel: vi.fn(),
          clear: vi.fn(),
        },
        pin: null,
        headingLevel: 3,
        units: "metric",
        center: () => null,
        direction: "ltr",
        reducedMotion: false,
        searchProvider: createFakeServices().search,
        hasPlaceSearch: true,
      } as unknown as DirectionsPanelInputs;
      await set(element, { body: { directions } });
      expect(screen.getByTestId("directions-panel")).toBeInTheDocument();
      expect(screen.queryByTestId("sheet-content")).toBeNull();
      await set(element, { body: contentBody() });
      expect(screen.queryByTestId("directions-panel")).toBeNull();
      expect(screen.getByTestId("sheet-content")).toBeInTheDocument();
    });

    it("leaves the title its focus for the section it opened on, and moves to a section it is then asked for", async () => {
      const { element } = await mountSheet({ body: contentBody("basemap") });
      expect(title()).toHaveFocus();
      expect(scrollIntoView).toHaveBeenCalledOnce();
      await set(element, { body: contentBody("pin") });
      await vi.waitFor(() => expect(sectionHeading("Pin")).toHaveFocus());
    });

    it("does not ask for a section again for the one it was given", async () => {
      const { element } = await mountSheet({ body: contentBody("basemap") });
      await element.updateComplete;
      scrollIntoView.mockClear();
      await set(element, { body: contentBody("basemap") });
      await set(element, { body: contentBody("basemap") });
      expect(scrollIntoView).not.toHaveBeenCalled();
    });

    it("forgets the section when the body goes, so the same section is asked for again", async () => {
      const { element } = await mountSheet({ body: contentBody("basemap") });
      await element.updateComplete;
      await set(element, { open: false, body: null });
      // The page's own restoreFocus moves focus off the closed sheet.
      title().blur();
      scrollIntoView.mockClear();
      await set(element, { open: true, body: contentBody("basemap") });
      await vi.waitFor(() => expect(scrollIntoView).toHaveBeenCalledOnce());
      expect(title()).toHaveFocus();
    });

    it("moves focus to the heading when asked, and does nothing before it has drawn", async () => {
      const { element } = await mountSheet({ body: contentBody() });
      title().blur();

      element.focusTitle();

      expect(title()).toHaveFocus();
      const fresh = document.createElement(tags.sheet) as SheetElement;
      expect(() => fresh.focusTitle()).not.toThrow();
    });

    describe("when something replaces the content", () => {
      const over = (name: string) => ({
        ...contentBody(),
        takeover: {
          key: name,
          title: name,
          back: { label: "Back", press: vi.fn() },
        },
      });
      const scroller = () =>
        surface().querySelector(`.${styles.content}`) as HTMLElement;
      const dropButton = () => screen.getByTestId("drop-pin-button");
      const back = () => screen.getByTestId("sheet-back");

      it("keeps one heading and one Close, hides the content without letting it go, and draws Back", async () => {
        const { element } = await mountSheet({ body: contentBody() });
        const content = screen.getByTestId("sheet-content").parentElement;

        await set(element, { body: over("card a"), heading: "Alert A" });

        expect(screen.getAllByRole("heading")).toEqual([title()]);
        expect(title()).toHaveTextContent("Alert A");
        expect(title().querySelector("bdi")).not.toBeNull();
        expect(screen.getAllByRole("button", { name: "Close" })).toHaveLength(
          1,
        );
        expect(content?.hidden).toBe(true);
        expect(content?.isConnected).toBe(true);
        expect(back()).toHaveTextContent("Back");
      });

      it("focuses the heading and starts at the top, and puts focus and scroll back with the content", async () => {
        const { element } = await mountSheet({ body: contentBody() });
        const origin = dropButton();
        origin.focus();
        scroller().scrollTop = 40;

        await set(element, { body: over("card a") });
        expect(title()).toHaveFocus();
        expect(scroller().scrollTop).toBe(0);

        scroller().scrollTop = 7;
        back().focus();
        await set(element, { body: over("card b") });
        expect(title()).toHaveFocus();
        expect(scroller().scrollTop).toBe(0);

        await set(element, { body: contentBody() });
        expect(origin).toHaveFocus();
        expect(scroller().scrollTop).toBe(40);
        expect(screen.queryByTestId("sheet-takeover")).toBeNull();
      });

      it("keeps the scroll the sheet put back for a control below the fold, as focus returns to it", async () => {
        const { element } = await mountSheet({ body: contentBody() });
        const origin = dropButton();
        origin.focus();
        scroller().scrollTop = 40;
        await set(element, { body: over("card a") });
        mockRect(scroller(), { left: 0, top: 0, width: 300, height: 600 });
        mockRect(origin, { left: 0, top: 560, width: 100, height: 40 });

        await set(element, { body: contentBody() });

        expect(origin).toHaveFocus();
        expect(scroller().scrollTop).toBe(40);
      });

      it("puts back the place of the latest trip out and back, not the first", async () => {
        const { element } = await mountSheet({ body: contentBody() });
        const first = dropButton();
        first.focus();
        scroller().scrollTop = 40;
        await set(element, { body: over("card a") });
        await set(element, { body: contentBody() });
        expect(scroller().scrollTop).toBe(40);

        const second = [
          ...scroller().querySelectorAll<HTMLElement>("button, input"),
        ].find((control) => control !== first);
        expect(second).toBeDefined();
        second?.focus();
        scroller().scrollTop = 7;
        await set(element, { body: over("card b") });
        await set(element, { body: contentBody() });

        expect(scroller().scrollTop).toBe(7);
        expect(second).toHaveFocus();
      });

      it("focuses the heading on the way back when what had focus has gone", async () => {
        const { element } = await mountSheet({ body: contentBody() });
        const origin = dropButton();
        origin.focus();
        await set(element, { body: over("card a") });
        origin.remove();

        await set(element, { body: contentBody() });

        expect(title()).toHaveFocus();
      });

      it("takes focus that has been left with nothing, and leaves focus elsewhere on the page alone", async () => {
        const outside = document.createElement("button");
        document.body.append(outside);
        const { element } = await mountSheet({ body: contentBody() });
        title().blur();
        await set(element, { body: over("card a") });
        expect(title()).toHaveFocus();

        outside.focus();
        await set(element, { body: over("card b") });
        expect(outside).toHaveFocus();
      });

      it("keeps focus where it is while the same thing is drawn again", async () => {
        const { element } = await mountSheet({ body: over("card a") });
        back().focus();

        await set(element, { body: over("card a") });

        expect(back()).toHaveFocus();
      });

      it("opens on it with focus on the heading, and forgets the place once closed", async () => {
        const { element } = await mountSheet({ body: over("card a") });
        expect(title()).toHaveFocus();

        await set(element, { open: false, body: null });
        title().blur();
        await set(element, { open: true, body: contentBody() });

        expect(title()).toHaveFocus();
      });
    });

    it("tells the content what it needs, so a part can announce and scroll", async () => {
      const { element, calls } = await mountSheet({
        body: contentBody("basemap"),
        reducedMotion: true,
      });
      const choice = screen.getByTestId("basemap-option-bright");
      fireEvent.click(choice.querySelector("input") as Element);
      await element.updateComplete;
      expect(calls.announce).toHaveBeenCalled();
      expect(scrollIntoView).toHaveBeenCalledWith(
        expect.objectContaining({ behavior: "auto" }),
      );
    });

    it("waits for what it composes before it says it has drawn", async () => {
      const { element } = await mountSheet({ body: null });
      element.body = contentBody();
      await element.updateComplete;
      expect(sectionHeading("Pin")).toBeInTheDocument();
    });
  });
});
