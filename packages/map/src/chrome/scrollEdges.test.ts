// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  refreshScrollEdges,
  scrollMoreOf,
  watchScrollEdges,
} from "./scrollEdges";

/** Gives a jsdom element the geometry of a scroll container. */
function sizeOf(
  element: HTMLElement,
  sizes: { scrollTop: number; clientHeight: number; scrollHeight: number },
): void {
  for (const [key, value] of Object.entries(sizes)) {
    Object.defineProperty(element, key, { value, configurable: true });
  }
}

describe("scrollMoreOf", () => {
  const element = document.createElement("div");

  it("says none when everything fits", () => {
    sizeOf(element, { scrollTop: 0, clientHeight: 100, scrollHeight: 100 });
    expect(scrollMoreOf(element)).toBe("none");
  });

  it("says below at the start of a column that overflows", () => {
    sizeOf(element, { scrollTop: 0, clientHeight: 100, scrollHeight: 300 });
    expect(scrollMoreOf(element)).toBe("below");
  });

  it("says both part of the way", () => {
    sizeOf(element, { scrollTop: 80, clientHeight: 100, scrollHeight: 300 });
    expect(scrollMoreOf(element)).toBe("both");
  });

  it("says above at the end", () => {
    sizeOf(element, { scrollTop: 200, clientHeight: 100, scrollHeight: 300 });
    expect(scrollMoreOf(element)).toBe("above");
  });

  it("ignores a fraction of a pixel at an edge", () => {
    sizeOf(element, { scrollTop: 0.4, clientHeight: 100, scrollHeight: 100.6 });
    expect(scrollMoreOf(element)).toBe("none");
  });
});

describe("scrollMoreOf with a part below the screen", () => {
  afterEach(() => {
    document.body.replaceChildren();
  });

  /** A column whose last 200 px are off screen, with 240 px of end padding: the content's own 40 and those 200. */
  function sheetContent(scrollTop: number): HTMLElement {
    const element = document.createElement("div");
    element.style.paddingBottom = "240px";
    document.body.append(element);
    sizeOf(element, { scrollTop, clientHeight: 600, scrollHeight: 900 });
    return element;
  }

  it("says below while the content's end is out of sight", () => {
    expect(scrollMoreOf(sheetContent(0), 200)).toBe("below");
  });

  it("says above once the content's end is in sight, though more padding can scroll", () => {
    // The visible part ends at 300 + 600 - 200 = 700; the content ends at 900 - 240 = 660.
    expect(scrollMoreOf(sheetContent(300), 200)).toBe("above");
  });

  it("counts only what is on screen", () => {
    // The visible part ends at 100 + 600 - 200 = 500, before the content's end at 660.
    expect(scrollMoreOf(sheetContent(100), 200)).toBe("both");
  });
});

describe("refreshScrollEdges", () => {
  it("writes what a given reader says", () => {
    const element = document.createElement("div");
    refreshScrollEdges(element, () => "above");
    expect(element.dataset.scrollMore).toBe("above");
  });

  it("writes what is left to scroll to as data-scroll-more", () => {
    const element = document.createElement("div");
    sizeOf(element, { scrollTop: 0, clientHeight: 100, scrollHeight: 300 });
    refreshScrollEdges(element);
    expect(element.dataset.scrollMore).toBe("below");
  });

  it("leaves the attribute alone while the state is the same, so a resize that changes nothing restyles nothing", () => {
    const element = document.createElement("div");
    const observer = new MutationObserver(() => undefined);
    observer.observe(element, { attributes: true });
    refreshScrollEdges(element, () => "below");
    expect(observer.takeRecords()).toHaveLength(1);
    refreshScrollEdges(element, () => "below");
    expect(observer.takeRecords()).toHaveLength(0);
    observer.disconnect();
  });
});

describe("watchScrollEdges", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("follows a scroll and a resize of the box or a child, and stops when told", () => {
    let resize: () => void = () => undefined;
    const observed: Element[] = [];
    const disconnect = vi.fn();
    class FakeResizeObserver {
      constructor(callback: () => void) {
        resize = callback;
      }
      observe = (target: Element) => observed.push(target);
      disconnect = disconnect;
    }
    vi.stubGlobal("ResizeObserver", FakeResizeObserver);
    const element = document.createElement("div");
    const child = document.createElement("p");
    element.append(child);

    const stop = watchScrollEdges(element);
    expect(observed).toEqual([element, child]);

    sizeOf(element, { scrollTop: 200, clientHeight: 100, scrollHeight: 300 });
    element.dispatchEvent(new Event("scroll"));
    expect(element.dataset.scrollMore).toBe("above");

    sizeOf(element, { scrollTop: 0, clientHeight: 300, scrollHeight: 300 });
    resize();
    expect(element.dataset.scrollMore).toBe("none");

    stop();
    expect(disconnect).toHaveBeenCalledTimes(1);
    sizeOf(element, { scrollTop: 200, clientHeight: 100, scrollHeight: 300 });
    element.dispatchEvent(new Event("scroll"));
    expect(element.dataset.scrollMore).toBe("none");
  });

  it("writes what a given reader says on a scroll", () => {
    vi.stubGlobal("ResizeObserver", undefined);
    const element = document.createElement("div");
    const read = vi.fn(() => "below" as const);
    const stop = watchScrollEdges(element, read);
    element.dispatchEvent(new Event("scroll"));
    expect(read).toHaveBeenCalledWith(element);
    expect(element.dataset.scrollMore).toBe("below");
    stop();
  });

  it("still follows the scroll where there is no ResizeObserver, until told to stop", () => {
    vi.stubGlobal("ResizeObserver", undefined);
    const element = document.createElement("div");
    const stop = watchScrollEdges(element);

    sizeOf(element, { scrollTop: 50, clientHeight: 100, scrollHeight: 300 });
    element.dispatchEvent(new Event("scroll"));
    expect(element.dataset.scrollMore).toBe("both");

    stop();
    sizeOf(element, { scrollTop: 0, clientHeight: 100, scrollHeight: 100 });
    element.dispatchEvent(new Event("scroll"));
    expect(element.dataset.scrollMore).toBe("both");
  });
});
