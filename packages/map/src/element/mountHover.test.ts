// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
/**
 * The line a measurement or a drawing stretches from its last point to the
 * pointer, which the map draws only while the pointer is over it.
 */
import type { FakeMapAdapter } from "@mapcairn/core";
import { act, fireEvent } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  button,
  container,
  destroyMounted,
  drawn,
  harness,
  mountOn,
} from "./elementTestHarness";

afterEach(destroyMounted);

const PREVIEW = '[class*="measurePreview"]';
const POINTER = { x: 120, y: 80 };

async function mounted(
  tool: "measure" | "draw",
  more: readonly "settings"[] = [],
) {
  const tools = harness();
  const element = container();
  await drawn(mountOn(element, tools, { tools: [tool, ...more] }));
  return { element, adapter: tools.adapters[0] as FakeMapAdapter };
}

/** The last position of the preview's first line, as the pair the SVG holds. */
function previewEnd(overlay: Element | null): [number, number] | null {
  const line = overlay?.querySelector(`polyline${PREVIEW}`);
  const pairs = line?.getAttribute("points")?.trim().split(/\s+/) ?? [];
  const last = pairs.at(-1)?.split(",").map(Number);
  return last === undefined ? null : [last[0] ?? Number.NaN, last[1] ?? 0];
}

function movePointer(element: HTMLElement) {
  act(() => {
    fireEvent.pointerMove(
      element.querySelector('[data-testid="map-host"]') as HTMLElement,
      { pointerType: "mouse", clientX: POINTER.x, clientY: POINTER.y },
    );
  });
}

describe("the line to the pointer", () => {
  it.each([
    ["measure", "Measure distance and area", "measure-overlay"],
    ["draw", "Draw shapes", "draw-overlay"],
  ] as const)(
    "is drawn by the %s tool from its last point to the pointer, and not before the pointer is over the map",
    async (tool, opener, overlayId) => {
      const { element, adapter } = await mounted(tool);
      (await button(element, opener)).click();
      await vi.waitFor(() =>
        expect(
          element.querySelector('[data-testid="map-host"]'),
        ).not.toBeNull(),
      );
      adapter.simulateClick({ lat: 1, lng: 1 });
      const overlay = () =>
        element.querySelector(`[data-testid="${overlayId}"]`);
      await vi.waitFor(() => expect(overlay()).not.toBeNull());
      expect(overlay()?.querySelector(PREVIEW)).toBeNull();

      movePointer(element);

      await vi.waitFor(() =>
        expect(overlay()?.querySelector(PREVIEW)).not.toBeNull(),
      );
      const [x, y] = previewEnd(overlay()) ?? [];
      const wanted = adapter.project(adapter.unproject(POINTER));
      expect(x).toBeCloseTo(wanted.x, 0);
      expect(y).toBeCloseTo(wanted.y, 0);
    },
  );

  it("is not drawn to a pointer over a map whose unfinished shape waits under a sheet", async () => {
    const { element, adapter } = await mounted("draw", ["settings"]);
    (await button(element, "Draw shapes")).click();
    await vi.waitFor(() =>
      expect(element.querySelector('[data-testid="map-host"]')).not.toBeNull(),
    );
    adapter.simulateClick({ lat: 1, lng: 1 });
    const overlay = () => element.querySelector('[data-testid="draw-overlay"]');
    await vi.waitFor(() => expect(overlay()).not.toBeNull());
    movePointer(element);
    await vi.waitFor(() =>
      expect(overlay()?.querySelector(PREVIEW)).not.toBeNull(),
    );
    (await button(element, "Settings")).click();
    await vi.waitFor(() =>
      expect(element.querySelector('[data-testid="draw-toolbar"]')).toBeNull(),
    );
    expect(overlay()).not.toBeNull();
    expect(overlay()?.querySelector(PREVIEW)).toBeNull();
  });
});
