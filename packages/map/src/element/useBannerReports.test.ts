// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import type { MapEngineError } from "@mapcairn/core";
import { renderHook } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { MapController } from "../controller/types";
import { useReportEngineError, useReportTileError } from "./useBannerReports";

function controller() {
  return {
    tileErrorChanged: vi.fn(),
    engineErrorChanged: vi.fn(),
  } as unknown as MapController & {
    tileErrorChanged: ReturnType<typeof vi.fn>;
    engineErrorChanged: ReturnType<typeof vi.fn>;
  };
}

const FAILED = { reason: "no-webgl" } as unknown as MapEngineError;

describe("useReportTileError", () => {
  it("tells the controller what the map reports, with no context", () => {
    const given = controller();
    const view = renderHook(({ failed }) => useReportTileError(given, failed), {
      initialProps: { failed: false },
    });
    view.rerender({ failed: true });

    expect(given.tileErrorChanged.mock.calls).toEqual([[false], [true]]);
  });
});

describe("useReportEngineError", () => {
  it("tells the controller why the map cannot run, when the page worded a notice", () => {
    const given = controller();

    renderHook(() => useReportEngineError(given, true, FAILED));

    expect(given.engineErrorChanged).toHaveBeenCalledWith(FAILED.reason);
  });

  it("reports none when the page worded no notice, or nothing failed", () => {
    const given = controller();

    renderHook(() => useReportEngineError(given, false, FAILED));
    renderHook(() => useReportEngineError(given, true, null));

    expect(given.engineErrorChanged.mock.calls).toEqual([[null], [null]]);
  });
});
