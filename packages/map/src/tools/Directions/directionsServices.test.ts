// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { FakeSearchProvider } from "@mapcairn/core";
import { describe, expect, it } from "vitest";
import {
  directionsServiceReadsOf,
  directionsServicesOf,
} from "./directionsServices";

const searchProvider = new FakeSearchProvider();

function inputs(searchIsStandIn: boolean, reducedMotion = false) {
  return {
    settings: { units: "imperial" },
    preferences: { reducedMotion, online: true },
    searchProvider,
    searchIsStandIn,
  } as const;
}

describe("directionsServiceReadsOf", () => {
  it("reads the units, the motion preference and the search provider", () => {
    expect(directionsServiceReadsOf(inputs(false, true))).toEqual({
      units: "imperial",
      reducedMotion: true,
      online: true,
      searchProvider,
      hasPlaceSearch: true,
    });
  });

  it("says the panel has no place search when the search port only stands in for one", () => {
    expect(directionsServiceReadsOf(inputs(true)).hasPlaceSearch).toBe(false);
    expect(directionsServiceReadsOf(inputs(false)).hasPlaceSearch).toBe(true);
  });
});

describe("directionsServicesOf", () => {
  it("adds the free center's position and the reading direction to what the services say", () => {
    const reads = directionsServiceReadsOf(inputs(false));
    const position = () => ({ lat: 1, lng: 2 });

    expect(directionsServicesOf(reads, { position } as never, "rtl")).toEqual({
      ...reads,
      center: position,
      direction: "rtl",
    });
  });
});
