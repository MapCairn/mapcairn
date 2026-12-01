// SPDX-License-Identifier: AGPL-3.0-only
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

describe("refreshScrollEdges", () => {
  it("writes what is left to scroll to as data-scroll-more", () => {
    const element = document.createElement("div");
    sizeOf(element, { scrollTop: 0, clientHeight: 100, scrollHeight: 300 });
    refreshScrollEdges(element);
    expect(element.dataset.scrollMore).toBe("below");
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
