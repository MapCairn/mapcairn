// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { afterEach, describe, expect, it, vi } from "vitest";
import { stubResizeObserver } from "../chrome/MapChrome/chromeTestHarness";
import { watchOverflow } from "./watchOverflow";

afterEach(() => {
  vi.unstubAllGlobals();
});

function scroller(scrollHeight: number, clientHeight: number): HTMLElement {
  const element = document.createElement("section");
  element.append(document.createElement("div"));
  shape(element, scrollHeight, clientHeight);
  return element;
}

function shape(
  element: HTMLElement,
  scrollHeight: number,
  clientHeight: number,
) {
  Object.defineProperty(element, "scrollHeight", {
    value: scrollHeight,
    configurable: true,
  });
  Object.defineProperty(element, "clientHeight", {
    value: clientHeight,
    configurable: true,
  });
}

describe("watchOverflow", () => {
  it("says at once whether the content is taller than the element", () => {
    stubResizeObserver();
    const tall = vi.fn();
    const fits = vi.fn();

    watchOverflow(scroller(500, 300), tall);
    watchOverflow(scroller(300, 300), fits);

    expect(tall).toHaveBeenCalledExactlyOnceWith(true);
    expect(fits).toHaveBeenCalledExactlyOnceWith(false);
  });

  it("says again when the element or its content changes size", () => {
    const observers = stubResizeObserver();
    const element = scroller(300, 300);
    const changed = vi.fn();
    watchOverflow(element, changed);

    shape(element, 500, 300);
    observers.trigger();
    shape(element, 300, 300);
    observers.trigger();

    expect(changed.mock.calls).toEqual([[false], [true], [false]]);
  });

  it("watches the element and each child it has, and nothing once stopped", () => {
    const observers = stubResizeObserver();
    const element = scroller(300, 300);
    const stop = watchOverflow(element, vi.fn());

    expect(observers.isObserved(element)).toBe(true);
    expect(observers.isObserved(element.firstElementChild as Element)).toBe(
      true,
    );

    stop();

    expect(observers.active).toBe(0);
  });

  it("says the content fits, and watches nothing, where the browser has no ResizeObserver", () => {
    vi.stubGlobal("ResizeObserver", undefined);
    const changed = vi.fn();

    const stop = watchOverflow(scroller(500, 300), changed);

    expect(changed).toHaveBeenCalledExactlyOnceWith(false);
    expect(stop).not.toThrow();
  });
});
