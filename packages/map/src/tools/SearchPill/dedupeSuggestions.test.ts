// @vitest-environment node
// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import type { SearchResult } from "@mapcairn/core";
import { describe, expect, it } from "vitest";
import { dedupeSuggestions } from "./dedupeSuggestions";

/** What a geocoder answers for "Stellenbosch": a town node, then its boundary. */
const STELLENBOSCH_NODE: SearchResult = {
  id: "photon:N29031043",
  label: "Stellenbosch",
  secondaryLabel: "Stellenbosch Local Municipality, Western Cape, South Africa",
  centre: { lat: -33.9346, lng: 18.8668 },
};
const STELLENBOSCH_BOUNDARY: SearchResult = {
  id: "photon:R9186557",
  label: "Stellenbosch",
  secondaryLabel: "Stellenbosch Local Municipality, Western Cape, South Africa",
  centre: { lat: -33.9321, lng: 18.8602 },
  bounds: { south: -33.97, west: 18.82, north: -33.9, east: 18.9 },
};
const STELLENBOSCH_FARM: SearchResult = {
  id: "photon:N1",
  label: "Stellenbosch",
  secondaryLabel: "Free State, South Africa",
  centre: { lat: -28.1, lng: 26.5 },
};
const CAPE_TOWN: SearchResult = {
  id: "photon:N2",
  label: "Cape Town",
  secondaryLabel: "Western Cape, South Africa",
  centre: { lat: -33.9249, lng: 18.4241 },
};

describe("dedupeSuggestions", () => {
  it("keeps the first of two places with the same name and area", () => {
    expect(
      dedupeSuggestions([STELLENBOSCH_NODE, STELLENBOSCH_BOUNDARY]),
    ).toEqual([STELLENBOSCH_NODE]);
  });

  it("keeps places with the same name in different areas", () => {
    const list = [STELLENBOSCH_NODE, STELLENBOSCH_FARM];
    expect(dedupeSuggestions(list)).toEqual(list);
  });

  it("keeps the order of what remains", () => {
    expect(
      dedupeSuggestions([
        CAPE_TOWN,
        STELLENBOSCH_NODE,
        STELLENBOSCH_FARM,
        STELLENBOSCH_BOUNDARY,
      ]),
    ).toEqual([CAPE_TOWN, STELLENBOSCH_NODE, STELLENBOSCH_FARM]);
  });

  it("ignores case, spacing and accents in the comparison", () => {
    const same: SearchResult = {
      ...STELLENBOSCH_BOUNDARY,
      label: "  STELLENBOSCH ",
      secondaryLabel:
        "stellenbösch local municipality,  western cape, south africa",
    };
    expect(dedupeSuggestions([STELLENBOSCH_NODE, same])).toEqual([
      STELLENBOSCH_NODE,
    ]);
  });

  it("joins a place with the same name that lies within a short walk, whatever its area says", () => {
    const near: SearchResult = {
      ...STELLENBOSCH_NODE,
      id: "other",
      secondaryLabel: "South Africa",
      centre: { lat: -33.9348, lng: 18.8669 },
    };
    expect(dedupeSuggestions([STELLENBOSCH_NODE, near])).toEqual([
      STELLENBOSCH_NODE,
    ]);
  });

  it("keeps a place with a different name at the same position", () => {
    const street: SearchResult = {
      ...STELLENBOSCH_NODE,
      id: "street",
      label: "Dorp Street",
    };
    expect(dedupeSuggestions([STELLENBOSCH_NODE, street])).toEqual([
      STELLENBOSCH_NODE,
      street,
    ]);
  });

  it("treats a place with no area as different from one that has an area, unless they lie close", () => {
    const bare: SearchResult = {
      id: "bare",
      label: "Stellenbosch",
      centre: { lat: -30, lng: 20 },
    };
    expect(dedupeSuggestions([STELLENBOSCH_NODE, bare])).toEqual([
      STELLENBOSCH_NODE,
      bare,
    ]);
    expect(dedupeSuggestions([bare, { ...bare, id: "bare2" }])).toEqual([bare]);
  });

  /** A kilometre of latitude, in degrees. */
  const KM = 1 / 111.19;
  const at = (result: SearchResult, north: number, east = 0): SearchResult => ({
    ...result,
    id: `${result.id}-moved`,
    centre: {
      lat: result.centre.lat + north * KM,
      lng: result.centre.lng + east * KM,
    },
  });

  it("keeps a place with no area apart from one with no area that lies further than a short walk", () => {
    const bare: SearchResult = {
      id: "bare",
      label: "Stellenbosch",
      centre: { lat: -30, lng: 20 },
    };
    expect(dedupeSuggestions([bare, at(bare, 1)])).toHaveLength(2);
  });

  it("keeps the same name in the same area when the places lie far apart", () => {
    expect(
      dedupeSuggestions([STELLENBOSCH_NODE, at(STELLENBOSCH_NODE, 50)]),
    ).toHaveLength(2);
  });

  it("joins the same name in the same area up to about five kilometres apart, and no further", () => {
    expect(
      dedupeSuggestions([STELLENBOSCH_NODE, at(STELLENBOSCH_NODE, 4.9)]),
    ).toHaveLength(1);
    expect(
      dedupeSuggestions([STELLENBOSCH_NODE, at(STELLENBOSCH_NODE, 5.1)]),
    ).toHaveLength(2);
  });

  it("joins the same name in a different area only within about a hundred metres, in any direction", () => {
    const other = { ...STELLENBOSCH_FARM, centre: STELLENBOSCH_NODE.centre };
    expect(
      dedupeSuggestions([STELLENBOSCH_NODE, at(other, 0.09)]),
    ).toHaveLength(1);
    expect(
      dedupeSuggestions([STELLENBOSCH_NODE, at(other, 0, 0.09)]),
    ).toHaveLength(1);
    expect(
      dedupeSuggestions([STELLENBOSCH_NODE, at(other, 0.11)]),
    ).toHaveLength(2);
    // A degree of longitude is shorter than a degree of latitude here, so 0.14
    // of one is about 116 metres on the ground.
    expect(
      dedupeSuggestions([STELLENBOSCH_NODE, at(other, 0, 0.14)]),
    ).toHaveLength(2);
    expect(
      dedupeSuggestions([STELLENBOSCH_NODE, at(other, 0.22)]),
    ).toHaveLength(2);
    expect(
      dedupeSuggestions([STELLENBOSCH_NODE, at(other, 0, 111)]),
    ).toHaveLength(2);
  });

  it("returns the same array when nothing repeats, and an empty one for none", () => {
    const list = [CAPE_TOWN, STELLENBOSCH_NODE];
    expect(dedupeSuggestions(list)).toBe(list);
    const none: readonly SearchResult[] = [];
    expect(dedupeSuggestions(none)).toBe(none);
  });
});
