// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import {
  createFakeServices,
  FakeMessageCatalogue,
  type LatLng,
  type UnitSystem,
} from "@mapcairn/core";
import { act, renderHook, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ServicesProvider } from "../../services";
import { LiveRegionProvider } from "../../ui/LiveRegion";
import { MEASURE_ANNOUNCE_DELAY_MS, useMeasure } from "./useMeasure";

function setup(units: UnitSystem = "metric", services = createFakeServices()) {
  const wrapper = ({ children }: { children: ReactNode }) => (
    <ServicesProvider services={services}>
      <LiveRegionProvider>{children}</LiveRegionProvider>
    </ServicesProvider>
  );
  const view = renderHook(
    ({ unit }: { unit: UnitSystem }) => useMeasure(unit),
    { wrapper, initialProps: { unit: units } },
  );
  return { ...view, services };
}

const polite = () => screen.getByTestId("live-region-polite").textContent;

async function advance(ms: number) {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });
}

const ORIGIN: LatLng = { lat: 0, lng: 0 };
/** One degree of longitude on the equator, about 111.2 km. */
const ONE_DEGREE_EAST: LatLng = { lat: 0, lng: 1 };

describe("useMeasure", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-01-01T00:00:00Z"));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("starts empty in distance mode with a zero readout", () => {
    const { result } = setup();

    expect(result.current.mode).toBe("distance");
    expect(result.current.points).toEqual([]);
    expect(result.current.total).toBeNull();
    expect(result.current.readout).toBe("0 m");
  });

  it("hands each action to the session and shows what it holds", () => {
    const { result } = setup();

    act(() => {
      result.current.addPoint(ORIGIN);
      result.current.addPoint(ONE_DEGREE_EAST);
    });
    expect(result.current.points).toEqual([ORIGIN, ONE_DEGREE_EAST]);
    expect(result.current.readout).toBe("111 km");

    act(() => result.current.movePoint(1, { lat: 0, lng: 2 }));
    expect(result.current.points[1]).toEqual({ lat: 0, lng: 2 });

    act(() => result.current.setMode("area"));
    expect(result.current.mode).toBe("area");
    expect(result.current.readout).toBe("0 m²");

    act(() => result.current.undo());
    expect(result.current.points).toEqual([ORIGIN]);

    act(() => result.current.clear());
    expect(result.current.points).toEqual([]);
  });

  it("keeps the same actions from one render to the next", () => {
    const { result, rerender } = setup();
    const first = result.current;

    rerender({ unit: "metric" });

    expect(result.current.addPoint).toBe(first.addPoint);
    expect(result.current.movePoint).toBe(first.movePoint);
    expect(result.current.undo).toBe(first.undo);
    expect(result.current.clear).toBe(first.clear);
    expect(result.current.setMode).toBe(first.setMode);
  });

  it("words the readout in the units it is given, as soon as they change", () => {
    const { result, rerender } = setup("metric");
    act(() => {
      result.current.addPoint(ORIGIN);
      result.current.addPoint(ONE_DEGREE_EAST);
    });

    rerender({ unit: "imperial" });

    expect(result.current.readout).toBe("69.1 mi");
  });

  it("words the readout in the catalogue's digits", () => {
    for (const [numberingSystem, native] of [
      ["latn", false],
      [undefined, true],
    ] as const) {
      const { result, unmount } = setup(
        "metric",
        createFakeServices({
          messages: new FakeMessageCatalogue({
            language: "fa",
            numberingSystem,
          }),
        }),
      );
      act(() => {
        result.current.addPoint(ORIGIN);
        result.current.addPoint(ONE_DEGREE_EAST);
      });

      expect(/[۰-۹]/u.test(result.current.readout)).toBe(native);
      unmount();
    }
  });

  it("announces the total through the announcer once the points have been still", async () => {
    const { result } = setup();
    act(() => {
      result.current.addPoint(ORIGIN);
      result.current.addPoint(ONE_DEGREE_EAST);
    });

    await advance(MEASURE_ANNOUNCE_DELAY_MS - 1);
    expect(polite()).toBe("");
    await advance(1);

    expect(polite()).toBe("Total distance 111 kilometres");
  });

  it("announces again, in the new units, when the units change", async () => {
    const { result, rerender } = setup("metric");
    act(() => {
      result.current.addPoint(ORIGIN);
      result.current.addPoint(ONE_DEGREE_EAST);
    });
    await advance(MEASURE_ANNOUNCE_DELAY_MS);
    expect(polite()).toBe("Total distance 111 kilometres");

    rerender({ unit: "imperial" });
    await advance(MEASURE_ANNOUNCE_DELAY_MS);

    expect(polite()).toBe("Total distance 69.1 miles");
  });

  it("stops a pending announcement on unmount", async () => {
    const { result, unmount } = setup();
    act(() => {
      result.current.addPoint(ORIGIN);
      result.current.addPoint(ONE_DEGREE_EAST);
    });

    expect(vi.getTimerCount()).toBeGreaterThan(0);
    unmount();

    expect(vi.getTimerCount()).toBe(0);
  });
});
