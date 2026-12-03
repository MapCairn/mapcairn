// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { FakeMapAdapter, type LocationFix } from "@mapcairn/core";
import { renderHook } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { useShowFix } from "./useShowFix";

const FIX: LocationFix = {
  position: { lat: 51.5, lng: -0.12 },
  accuracyMetres: 30,
  timestamp: 0,
};

describe("useShowFix", () => {
  it("fits the accuracy circle of a fix on the map it is given, with no context", () => {
    const adapter = new FakeMapAdapter();
    const fit = vi.spyOn(adapter, "fitBounds");

    renderHook(() => useShowFix(adapter, FIX));

    expect(fit).toHaveBeenCalledOnce();
    expect(fit.mock.calls[0]?.[1]).toMatchObject({ maxZoom: 15 });
  });

  it("does nothing without a fix or without a map", () => {
    const adapter = new FakeMapAdapter();
    const fit = vi.spyOn(adapter, "fitBounds");

    renderHook(() => useShowFix(adapter, null));
    renderHook(() => useShowFix(null, FIX));

    expect(fit).not.toHaveBeenCalled();
  });
});
