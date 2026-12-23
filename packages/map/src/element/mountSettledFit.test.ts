// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
/**
 * The fit a drawn shape's palette command asks for, on a mounted map: it is
 * made at once, and made again when the Draw toolbar arrives or grows after it.
 */
import {
  type DrawShape,
  encodeShapes,
  type FakeMapAdapter,
  MemoryUrlState,
  type Services,
} from "@mapcairn/core";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  mockRect,
  stubResizeObserver,
} from "../chrome/MapChrome/chromeTestHarness";
import {
  container,
  destroyMounted,
  drawn,
  harness,
  mount,
  remember,
} from "./elementTestHarness";

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  destroyMounted();
});

const SHAPE: DrawShape = {
  id: "a",
  kind: "polygon",
  label: "",
  done: true,
  vertices: [
    { lat: 40, lng: 10 },
    { lat: 40, lng: 12 },
    { lat: 42, lng: 11 },
  ],
};

const DESKTOP = { left: 0, top: 0, width: 1280, height: 720 };
const TOOLBAR_HEIGHT = 120;

/** Lays a slot out as the grid would, as the measurement reads it. */
function laySlot(
  root: HTMLElement,
  name: string,
  box: { top: number; height: number; width: number; left: number },
): void {
  const slot = root.querySelector<HTMLElement>(`[data-chrome="${name}"]`);
  for (const [key, value] of Object.entries({
    offsetTop: box.top,
    offsetHeight: box.height,
    offsetWidth: box.width,
    offsetLeft: box.left,
  })) {
    Object.defineProperty(slot, key, { value, configurable: true });
  }
}

async function mountedWithShape(
  fakeFrames = false,
  layout?: (root: HTMLElement) => void,
) {
  const observed = stubResizeObserver();
  const element = container();
  const tools = harness();
  const handle = remember(
    mount(
      element,
      { tools: ["draw"] },
      {
        ...tools.dependencies,
        decorateServices: (services: Services) => ({
          ...services,
          url: new MemoryUrlState({ shapes: encodeShapes([SHAPE]) ?? "" }),
        }),
      },
    ),
  );
  await drawn(handle);
  const root = await vi.waitFor(() => {
    const found = element.querySelector<HTMLElement>("[data-chrome-root]");
    expect(found).not.toBeNull();
    return found as HTMLElement;
  });
  mockRect(root, DESKTOP);
  layout?.(root);
  observed.trigger();
  // The first measurement chooses the layout; the bar's reach counts in the next.
  observed.trigger();
  const fitBounds = vi.spyOn(tools.adapters[0] as FakeMapAdapter, "fitBounds");
  handle.openCommandPalette();
  const field = await vi.waitFor(() => {
    const found = element.querySelector<HTMLInputElement>(
      'input[role="combobox"]',
    );
    expect(found).not.toBeNull();
    return found as HTMLInputElement;
  });
  field.value = "area";
  field.dispatchEvent(new Event("input", { bubbles: true }));
  await vi.waitFor(() =>
    expect(element.querySelectorAll('dialog [role="option"]')).toHaveLength(1),
  );
  if (fakeFrames) {
    vi.useFakeTimers({
      toFake: ["requestAnimationFrame", "cancelAnimationFrame"],
    });
  }
  field.dispatchEvent(
    new KeyboardEvent("keydown", { key: "Enter", bubbles: true }),
  );
  if (fakeFrames) {
    // A wait that advances fake frames would use up the ones the test counts.
    for (
      let turn = 0;
      turn < 20 && fitBounds.mock.calls.length === 0;
      turn += 1
    ) {
      await Promise.resolve();
    }
    expect(fitBounds).toHaveBeenCalledTimes(1);
  } else {
    await vi.waitFor(() => expect(fitBounds).toHaveBeenCalledTimes(1));
  }
  /** Lays the Draw toolbar's slot out as the grid would, and reports it. */
  const toolbarArrives = (height: number) => {
    const slot = root.querySelector<HTMLElement>(
      '[data-chrome="bottom-center"]',
    );
    for (const [key, value] of Object.entries({
      offsetTop: DESKTOP.height - 12 - height,
      offsetHeight: height,
      offsetWidth: 300,
      offsetLeft: 490,
    })) {
      Object.defineProperty(slot, key, { value, configurable: true });
    }
    mockRect(slot as HTMLElement, {
      left: 490,
      top: DESKTOP.height - 12 - height,
      width: 300,
      height,
    });
    observed.trigger();
  };
  return { handle, fitBounds, toolbarArrives };
}

describe("a drawn shape's fit on a mounted map", () => {
  it("is made again, clear of the toolbar, when the toolbar arrives after it", async () => {
    const { fitBounds, toolbarArrives } = await mountedWithShape();
    const first = fitBounds.mock.calls[0]?.[1]?.padding;

    toolbarArrives(TOOLBAR_HEIGHT);

    expect(fitBounds).toHaveBeenCalledTimes(2);
    const second = fitBounds.mock.calls[1]?.[1]?.padding;
    expect(second?.bottom).toBeGreaterThanOrEqual(TOOLBAR_HEIGHT + 12 + 32);
    expect(second?.bottom).toBeGreaterThan(first?.bottom ?? 0);
  });

  it("is not made again when the map is destroyed first", async () => {
    const { handle, fitBounds, toolbarArrives } = await mountedWithShape();

    handle.destroy();
    toolbarArrives(TOOLBAR_HEIGHT);

    expect(fitBounds).toHaveBeenCalledTimes(1);
  });

  it("follows a toolbar that arrives a frame later", async () => {
    const early = await mountedWithShape(true);
    vi.advanceTimersToNextFrame();
    early.toolbarArrives(TOOLBAR_HEIGHT);
    expect(early.fitBounds).toHaveBeenCalledTimes(2);
  });

  it("does not follow a toolbar that arrives after the frames it waits", async () => {
    const late = await mountedWithShape(true);
    vi.advanceTimersToNextFrame();
    vi.advanceTimersToNextFrame();
    late.toolbarArrives(TOOLBAR_HEIGHT);
    expect(late.fitBounds).toHaveBeenCalledTimes(1);
  });

  it("keeps the shape clear of the end stack as the chrome measured it", async () => {
    const { fitBounds } = await mountedWithShape(false, (root) => {
      laySlot(root, "end-stack", {
        top: 12,
        height: 100,
        width: 140,
        left: 1128,
      });
    });

    const padding = fitBounds.mock.calls[0]?.[1]?.padding;
    // The stack's reach of 140 and its 12 px inset, with 16 px.
    expect(padding?.right).toBe(168);
  });
});
