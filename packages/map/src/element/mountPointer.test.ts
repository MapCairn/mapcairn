// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
/**
 * What a mounted map does with the pointer and the zoom buttons: the position
 * under the pointer in the readout, the crosshair a measurement takes its
 * points from, and the zoom level said after a zoom button.
 */
import { fireEvent } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  button,
  container,
  destroyMounted,
  drawn,
  harness,
  mountOn,
} from "./elementTestHarness";
import type { MapCairnOptions } from "./types";
import { ZOOM_ANNOUNCE_DELAY_MS } from "./useZoomAnnouncement";

afterEach(() => {
  vi.useRealTimers();
  destroyMounted();
});

async function mounted(options: MapCairnOptions = {}) {
  const tools = harness();
  const element = container();
  await drawn(mountOn(element, tools, options));
  return { element };
}

const byTestId = (element: HTMLElement, id: string) =>
  element.querySelector<HTMLElement>(`[data-testid="${id}"]`);

describe("the position under the pointer", () => {
  it("shows in the readout while the pointer is over the map, and goes when it leaves the readout", async () => {
    const { element } = await mounted();
    const readout = await vi.waitFor(() => {
      const found = byTestId(element, "map-readout");
      expect(found).not.toBeNull();
      return found as HTMLElement;
    });
    const coordinates = /-?\d+\.\d{5}, -?\d+\.\d{5}/;
    expect(readout.textContent).not.toMatch(coordinates);

    fireEvent.pointerMove(byTestId(element, "map-host") as HTMLElement, {
      pointerType: "mouse",
      clientX: 20,
      clientY: 30,
    });

    await vi.waitFor(() => expect(readout.textContent).toMatch(coordinates));
    fireEvent.pointerLeave(readout, { pointerType: "mouse" });
    await vi.waitFor(() =>
      expect(readout.textContent).not.toMatch(coordinates),
    );
  });
});

describe("the crosshair of a measurement", () => {
  it("is drawn over the middle of the map while the measure tool is open, and not before or after", async () => {
    const { element } = await mounted({ tools: ["measure"] });
    expect(byTestId(element, "centre-crosshair")).toBeNull();

    (await button(element, "Measure distance and area")).click();
    await vi.waitFor(() =>
      expect(byTestId(element, "centre-crosshair")).not.toBeNull(),
    );
    expect(byTestId(element, "measure-overlay")).not.toBeNull();

    (await button(element, "Measure distance and area")).click();
    await vi.waitFor(() =>
      expect(byTestId(element, "centre-crosshair")).toBeNull(),
    );
  });
});

describe("the zoom buttons", () => {
  it("say the zoom level once it has settled, politely", async () => {
    const { element } = await mounted();
    const polite = () =>
      element.querySelector('[data-testid="live-region-polite"]')?.textContent;
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });

    (await button(element, "Zoom in")).click();
    await vi.advanceTimersByTimeAsync(ZOOM_ANNOUNCE_DELAY_MS - 1);
    expect(polite() ?? "").not.toMatch(/Zoom level/);
    await vi.advanceTimersByTimeAsync(2000);

    expect(polite()).toMatch(/Zoom level \d/);
  });
});
