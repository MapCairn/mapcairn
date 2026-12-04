// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { DEFAULT_FAKE_VIEW, FakeMapAdapter } from "@mapcairn/core";
import { vi } from "vitest";
import type { MapContextValue } from "../../host";

/**
 * A map context value for unit tests of the chrome, which read the map but
 * must not start an engine. Defaults to a mounted {@link FakeMapAdapter} at the
 * fake default view.
 */
export function testMapContext(
  overrides: Partial<MapContextValue> = {},
): MapContextValue {
  return {
    adapter: new FakeMapAdapter(),
    hostElement: null,
    view: DEFAULT_FAKE_VIEW,
    projection: "flat",
    minZoom: 0,
    maxZoom: 18,
    canZoomIn: true,
    canZoomOut: true,
    loading: false,
    tileError: false,
    error: null,
    retry: () => {},
    focusMap: () => {},
    onUserZoom: () => () => {},
    ...overrides,
  };
}

/** Collected `ResizeObserver` callbacks, so a test can report a resize. */
export interface ResizeObserverStub {
  /**
   * Calls every live observer, as if each observed element had resized, or
   * only the observers watching `target`.
   */
  trigger(target?: Element): void;
  /** How many observers are connected. */
  readonly active: number;
  /** Whether any connected observer is watching the element. */
  isObserved(element: Element): boolean;
}

/**
 * Replaces `ResizeObserver` with a stub that records callbacks (undo it with
 * `vi.unstubAllGlobals()`). happy-dom does no layout, so tests mock
 * `getBoundingClientRect` and then `trigger()`.
 */
export function stubResizeObserver(): ResizeObserverStub {
  const live = new Set<ResizeObserverStubInstance>();
  class ResizeObserverStubInstance {
    readonly targets = new Set<Element>();
    constructor(readonly callback: ResizeObserverCallback) {}
    observe(target: Element): void {
      this.targets.add(target);
      live.add(this);
    }
    unobserve(target: Element): void {
      this.targets.delete(target);
    }
    disconnect(): void {
      this.targets.clear();
      live.delete(this);
    }
  }
  vi.stubGlobal("ResizeObserver", ResizeObserverStubInstance);
  return {
    trigger(target) {
      for (const observer of [...live]) {
        if (target === undefined || observer.targets.has(target)) {
          observer.callback([], observer as unknown as ResizeObserver);
        }
      }
    },
    get active() {
      return live.size;
    },
    isObserved(element) {
      return [...live].some((observer) => observer.targets.has(element));
    },
  };
}

/** A box for a mocked `getBoundingClientRect`. */
export interface TestBox {
  readonly left: number;
  readonly top: number;
  readonly width: number;
  readonly height: number;
}

/** Makes `element.getBoundingClientRect()` return a fixed box. */
export function mockRect(element: Element, box: TestBox): void {
  const rect = {
    ...box,
    x: box.left,
    y: box.top,
    right: box.left + box.width,
    bottom: box.top + box.height,
  };
  element.getBoundingClientRect = () => rect as DOMRect;
}
