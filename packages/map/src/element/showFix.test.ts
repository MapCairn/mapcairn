// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { FakeMapAdapter, type LocationFix } from "@mapcairn/core";
import { describe, expect, it, vi } from "vitest";
import { showFix } from "./showFix";

const FIX: LocationFix = {
  position: { lat: 51.5, lng: -0.12 },
  accuracyMetres: 30,
  timestamp: 0,
};

describe("showFix", () => {
  it("fits the accuracy circle of a fix, no closer than the locate zoom, with room round it", () => {
    const adapter = new FakeMapAdapter();
    const fit = vi.spyOn(adapter, "fitBounds");

    showFix(adapter, FIX);

    expect(fit).toHaveBeenCalledOnce();
    expect(fit.mock.calls[0]?.[1]).toEqual({
      maxZoom: 15,
      padding: { top: 32, right: 32, bottom: 32, left: 32 },
    });
  });

  it("fits no more than 25 km of a very coarse fix", () => {
    const adapter = new FakeMapAdapter();
    const fit = vi.spyOn(adapter, "fitBounds");

    showFix(adapter, { ...FIX, accuracyMetres: 5_000_000 });
    showFix(adapter, { ...FIX, accuracyMetres: 25_000 });

    expect(fit.mock.calls[0]?.[0]).toEqual(fit.mock.calls[1]?.[0]);
  });

  it("does nothing without a fix or without a map", () => {
    const adapter = new FakeMapAdapter();
    const fit = vi.spyOn(adapter, "fitBounds");

    showFix(adapter, null);
    showFix(null, FIX);

    expect(fit).not.toHaveBeenCalled();
  });
});
