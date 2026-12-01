// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import {
  announceDetent,
  BUILT_IN_BASEMAP_CATALOGUE,
  createFakeServices,
  FakeClipboard,
  FakeSearchProvider,
} from "@mapcairn/core";
import { fireEvent, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mountElement, unmountElements } from "../../elementTestUtils";
import { definePrivateElements } from "../../lit/elements";
import type { SheetParts } from "../../panels/SheetContent/sheetParts";
import { ENGLISH_MESSAGES } from "../../services/englishMessages";
import type { DirectionsPanelInputs } from "../../tools/Directions/directionsPanelBinding";
import { stubResizeObserver } from "../MapChrome/chromeTestHarness";
import {
  container as brandContainer,
  slot as brandSlot,
} from "./brandSlot.css";
import * as styles from "./Sheet.css";
import type { SheetElement } from "./SheetElement";
import { tabbableIn } from "./sheetFocus";

const tags = definePrivateElements();

const VIEWPORT_HEIGHT = 800;

/** Animation frames the element asked for, run by the test. */
let frames: FrameRequestCallback[];
let cancelFrame: ReturnType<typeof vi.fn>;
let scrollIntoView: ReturnType<typeof vi.fn>;
const originalScroll = Element.prototype.scrollIntoView;

beforeEach(() => {
  frames = [];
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
    heading: "Map options",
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
    catalogue: BUILT_IN_BASEMAP_CATALOGUE,
    value: "liberty",
    unavailable: new Set(),
    onChange: vi.fn(),
    clearUnavailable: vi.fn(),
  };
}

function pinPart(): NonNullable<SheetParts["pin"]> {
  return {
    pin: { position: { lat: 1, lng: 2 }, onClear: vi.fn() },
    dropPin: vi.fn(),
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

  it("is a dialog labelled by its heading, in the light DOM, with no text but the title", async () => {
    const { element } = await mountSheet();
    const dialog = screen.getByRole("dialog", { name: "Map options" });
    expect(dialog).toBe(surface());
    expect(dialog.parentElement).toBe(element);
    expect(element.shadowRoot).toBeNull();
    expect(dialog).toHaveAttribute("id", "map-options-sheet");
    expect(dialog).toHaveAttribute("data-chrome", "sheet");
    expect(dialog).toHaveAttribute("data-detent", "half");
    expect(dialog).not.toHaveAttribute("aria-modal");
    expect(dialog).not.toHaveAttribute("inert");
    expect(dialog.className).toBe(styles.surface);
    expect(title()).toHaveAttribute("id", "sheet-1-title");
    expect(title()).toHaveAttribute("tabindex", "-1");
    // Whitespace between the tags would be text of the page.
    expect(element.textContent).toBe("Map options");
    expect(element.querySelector("[style]:not([data-chrome])")).toBeNull();
  });

  it("is a complementary region with no handle in the panel layout, and inert while closed", async () => {
    const { element } = await mountSheet({ layout: "panel", open: false });
    const panel = screen.getByRole("complementary", {
      name: "Map options",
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
      await set(element, { heading: "Map options 2", detent: "full" });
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

    it("keeps focus where it is when it is moved on the page, and leaves nothing to restore", async () => {
      const { element, calls } = await mountSheet();
      handle().focus();
      const parent = document.createElement("div");
      document.body.append(parent);
      parent.append(element);
      await element.updateComplete;
      expect(calls.restoreFocus).not.toHaveBeenCalled();
      expect(title()).not.toHaveFocus();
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
      // From the title, which is not in the tab order, Shift+Tab wraps too.
      title().focus();
      key(title(), { key: "Tab", shiftKey: true });
      expect(close()).toHaveFocus();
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
      expect(observers.active).toBe(1);
      expect(observers.isObserved(surface())).toBe(true);
      await set(element, { open: false });
      expect(observers.active).toBe(0);
      await set(element, { open: true });
      expect(observers.active).toBe(1);
      await set(element, { heading: "Updated" });
      expect(observers.active).toBe(1);
      await set(element, { layout: "sheet" });
      expect(observers.active).toBe(0);
    });

    it("stops watching when it leaves the page, and watches again when it returns", async () => {
      const observers = stubResizeObserver();
      const { element, calls } = await mountSheet({ layout: "panel" });
      element.remove();
      expect(observers.active).toBe(0);
      expect(calls.publishPanelEdge).toHaveBeenLastCalledWith(null);
      document.body.append(element);
      await element.updateComplete;
      expect(observers.active).toBe(1);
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

    it("publishes its top once a frame, and a frame the sheet's leaving cancelled publishes nothing", async () => {
      const { element, calls } = await mountSheet({ detent: "half" });
      press(handle(), 400);
      fireEvent.pointerMove(handle(), { pointerId: 1, clientY: 360 });
      expect(frames).toHaveLength(1);
      const published = calls.publishSheetTop.mock.calls.length;
      element.remove();
      expect(cancelFrame).toHaveBeenCalledExactlyOnceWith(1);
      const afterLeaving = calls.publishSheetTop.mock.calls.length;
      for (const frame of frames) {
        frame(0);
      }
      expect(calls.publishSheetTop.mock.calls.length).toBe(afterLeaving);
      expect(afterLeaving).toBeGreaterThan(published - 1);
    });

    it("is over when the sheet leaves the page, so a press that follows starts a new one", async () => {
      const { element } = await mountSheet({ detent: "half" });
      press(handle(), 400);
      fireEvent.pointerMove(handle(), { pointerId: 1, clientY: 360 });
      element.remove();
      document.body.append(element);
      await element.updateComplete;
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

    it("draws no row for a container with nothing to see", async () => {
      await mountSheet({ brand: brandNode(" ") });
      expect(screen.queryByTestId("sheet-brand")).toBeNull();
    });

    it("draws the container in a decorative row above the title, with nothing in it to focus", async () => {
      const node = brandNode(mark);
      await mountSheet({ brand: node });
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
      const { element } = await mountSheet({ brand: node });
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
      const { element } = await mountSheet({ brand: first });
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
      const { element } = await mountSheet({ brand: node });
      await set(element, { brand: undefined });
      expect(screen.queryByTestId("sheet-brand")).toBeNull();
      expect(node.parentElement).toBeNull();
    });

    it("stops watching the container and leaves what the host put in it when the sheet leaves the page", async () => {
      const node = brandNode(mark);
      const { element } = await mountSheet({ brand: node });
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

    it("marks the detent on the surface, so the stylesheet can leave the row out at peek", async () => {
      await mountSheet({ brand: brandNode(mark), detent: "peek" });
      expect(surface()).toHaveAttribute("data-detent", "peek");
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
      expect(sectionHeading("Basemap")).toBeInTheDocument();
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
        centre: () => null,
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

    it("moves focus to the pin's card when asked, after the title took it", async () => {
      const { element } = await mountSheet({ body: contentBody() });
      expect(title()).toHaveFocus();
      element.focusCard();
      await vi.waitFor(() =>
        expect(screen.getByTestId("pin-card-heading")).toHaveFocus(),
      );
    });

    it("has nothing to focus for a pin's card while the content is not drawn", async () => {
      const { element } = await mountSheet({ body: null });
      expect(() => element.focusCard()).not.toThrow();
      expect(title()).toHaveFocus();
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
