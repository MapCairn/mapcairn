// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { FakeSearchProvider } from "@mapcairn/core";
import { describe, expect, it, vi } from "vitest";
import { directionsPart } from "./directionsPart";
import type { DirectionsView } from "./directionsView";

describe("directionsPart", () => {
  const services = {
    units: "metric",
    centre: () => null,
    direction: "ltr",
    reducedMotion: false,
    online: true,
    searchProvider: new FakeSearchProvider(),
    hasPlaceSearch: true,
  } as const;
  const directions = {} as DirectionsView;

  it("takes the group headings as h3 unless it is told otherwise", () => {
    expect(
      directionsPart({ directions, pin: null }, services).headingLevel,
    ).toBe(3);
    expect(
      directionsPart({ directions, pin: null, headingLevel: 4 }, services)
        .headingLevel,
    ).toBe(4);
  });

  it("hands over what it is told and what the services give", () => {
    const getBias = vi.fn();

    expect(
      directionsPart(
        { directions, pin: null, getBias, note: "Routing note" },
        services,
      ),
    ).toEqual({
      ...services,
      directions,
      pin: null,
      getBias,
      note: "Routing note",
      headingLevel: 3,
    });
  });
});
