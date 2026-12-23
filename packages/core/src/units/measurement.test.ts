// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { describe, expect, it } from "vitest";
import { FakeMessageCatalog } from "../fakes/FakeMessageCatalog";
import { formatMessage } from "../messages/formatMessage";
import type { Message } from "../ports/messages";
import {
  type AreaUnitMessageKey,
  type DistanceUnit,
  type DistanceUnitMessageKey,
  describeArea,
  describeDistance,
  describeDistanceReading,
  formatArea,
  formatDistance,
  readArea,
  readDistance,
} from "./index";

/** The English text of a message, as the live region would say it. */
const EN = new FakeMessageCatalog();

const english = (value: Message) =>
  formatMessage(new FakeMessageCatalog(), value);

describe("formatDistance (metric)", () => {
  it("shows whole meters under a kilometer", () => {
    expect(formatDistance(850, "metric", EN)).toBe("850 m");
    expect(formatDistance(0, "metric", EN)).toBe("0 m");
    expect(formatDistance(849.6, "metric", EN)).toBe("850 m");
  });

  it("switches to kilometers when the rounded meters reach 1,000", () => {
    expect(formatDistance(999.4, "metric", EN)).toBe("999 m");
    expect(formatDistance(999.6, "metric", EN)).toBe("1 km");
    expect(formatDistance(1000, "metric", EN)).toBe("1 km");
  });

  it("keeps fewer decimals as the distance grows", () => {
    expect(formatDistance(1250, "metric", EN)).toBe("1.25 km");
    expect(formatDistance(12_340, "metric", EN)).toBe("12.3 km");
    expect(formatDistance(123_456, "metric", EN)).toBe("123 km");
    expect(formatDistance(1_234_567, "metric", EN)).toBe("1,235 km");
  });
});

describe("formatDistance (imperial)", () => {
  it("shows whole feet under 0.1 miles", () => {
    expect(formatDistance(100, "imperial", EN)).toBe("328 ft");
    expect(formatDistance(0, "imperial", EN)).toBe("0 ft");
  });

  it("switches to miles at 0.1 miles", () => {
    expect(formatDistance(160.9344, "imperial", EN)).toBe("0.1 mi");
    expect(formatDistance(1609.344, "imperial", EN)).toBe("1 mi");
    expect(formatDistance(2012, "imperial", EN)).toBe("1.25 mi");
    expect(formatDistance(32_187, "imperial", EN)).toBe("20 mi");
  });
});

describe("formatArea (metric)", () => {
  it("shows whole square meters under a hectare", () => {
    expect(formatArea(850, "metric", EN)).toBe("850 m²");
    expect(formatArea(0, "metric", EN)).toBe("0 m²");
  });

  it("switches to hectares when the rounded area reaches 10,000 m²", () => {
    expect(formatArea(9999.4, "metric", EN)).toBe("9,999 m²");
    expect(formatArea(9999.6, "metric", EN)).toBe("1 ha");
    expect(formatArea(12_500, "metric", EN)).toBe("1.25 ha");
    expect(formatArea(500_000, "metric", EN)).toBe("50 ha");
  });

  it("switches to square kilometers at one square kilometer", () => {
    expect(formatArea(2_500_000, "metric", EN)).toBe("2.5 km²");
    expect(formatArea(250_000_000, "metric", EN)).toBe("250 km²");
  });
});

describe("formatArea (imperial)", () => {
  it("shows square feet under 0.1 acres", () => {
    expect(formatArea(100, "imperial", EN)).toBe("1,076 ft²");
    expect(formatArea(0, "imperial", EN)).toBe("0 ft²");
  });

  it("switches to acres, then square miles", () => {
    expect(formatArea(404.68564224, "imperial", EN)).toBe("0.1 ac");
    expect(formatArea(4046.8564224, "imperial", EN)).toBe("1 ac");
    expect(formatArea(40_468.564224, "imperial", EN)).toBe("10 ac");
    expect(formatArea(2_589_988.110336, "imperial", EN)).toBe("1 mi²");
    expect(formatArea(5_000_000, "imperial", EN)).toBe("1.93 mi²");
  });
});

describe("readDistance and readArea", () => {
  it("return the rounded value and its unit", () => {
    expect(readDistance(1250, "metric")).toEqual({ value: 1.25, unit: "km" });
    expect(readDistance(100, "imperial")).toEqual({ value: 328, unit: "ft" });
    expect(readArea(12_500, "metric")).toEqual({ value: 1.25, unit: "ha" });
    expect(readArea(5_000_000, "imperial")).toEqual({
      value: 1.93,
      unit: "mi2",
    });
  });
});

describe("describeDistance", () => {
  it("spells the unit out, with correct singular and plural", () => {
    expect(english(describeDistance(20, "metric"))).toBe("20 meters");
    expect(english(describeDistance(1, "metric"))).toBe("1 meter");
    expect(english(describeDistance(1250, "metric"))).toBe("1.25 kilometers");
    expect(english(describeDistance(1000, "metric"))).toBe("1 kilometer");
    expect(english(describeDistance(100, "imperial"))).toBe("328 feet");
    expect(english(describeDistance(0.3048, "imperial"))).toBe("1 foot");
    expect(english(describeDistance(1609.344, "imperial"))).toBe("1 mile");
    expect(english(describeDistance(2012, "imperial"))).toBe("1.25 miles");
  });
});

describe("describeArea", () => {
  it("spells the unit out, with correct singular and plural", () => {
    expect(english(describeArea(850, "metric"))).toBe("850 square meters");
    expect(english(describeArea(1, "metric"))).toBe("1 square meter");
    expect(english(describeArea(12_500, "metric"))).toBe("1.25 hectares");
    expect(english(describeArea(10_000, "metric"))).toBe("1 hectare");
    expect(english(describeArea(2_500_000, "metric"))).toBe(
      "2.5 square kilometers",
    );
    expect(english(describeArea(1_000_000, "metric"))).toBe(
      "1 square kilometer",
    );
    expect(english(describeArea(100, "imperial"))).toBe("1,076 square feet");
    expect(english(describeArea(0.09290304, "imperial"))).toBe("1 square foot");
    expect(english(describeArea(4046.8564224, "imperial"))).toBe("1 acre");
    expect(english(describeArea(40_468.564224, "imperial"))).toBe("10 acres");
    expect(english(describeArea(5_000_000, "imperial"))).toBe(
      "1.93 square miles",
    );
    expect(english(describeArea(2_589_988.110336, "imperial"))).toBe(
      "1 square mile",
    );
  });
});

describe("measurements in another language", () => {
  it("returns the unit's key with the rounded figure, not English", () => {
    expect(describeDistance(1250, "metric")).toEqual({
      key: "units.kilometer",
      params: { count: 1.25 },
    });
    expect(describeArea(2_500_000, "metric")).toEqual({
      key: "units.squareKilometer",
      params: { count: 2.5 },
    });
  });

  it("words a distance in the language of the catalog that formats it", () => {
    const afrikaans = new FakeMessageCatalog({
      language: "af",
      overrides: { "units.kilometer": "{count} kilometer|{count} kilometer" },
    });
    expect(formatMessage(afrikaans, describeDistance(1250, "metric"))).toBe(
      "1,25 kilometer",
    );
  });

  it("groups and separates short figures for the language asked for", () => {
    expect(
      formatDistance(
        1_234_567,
        "metric",
        new FakeMessageCatalog({ language: "de" }),
      ),
    ).toBe("1.235 km");
    expect(
      formatArea(12_500, "metric", new FakeMessageCatalog({ language: "de" })),
    ).toBe("1,25 ha");
  });
});

describe("unit symbols and the reading pattern", () => {
  it("takes each distance symbol from the catalog", () => {
    const messages = new FakeMessageCatalog({
      overrides: {
        "units.symbol.meter": "mtr",
        "units.symbol.kilometer": "kmt",
        "units.symbol.foot": "vt",
        "units.symbol.mile": "myl",
      },
    });
    expect(formatDistance(850, "metric", messages)).toBe("850 mtr");
    expect(formatDistance(1250, "metric", messages)).toBe("1.25 kmt");
    expect(formatDistance(100, "imperial", messages)).toBe("328 vt");
    expect(formatDistance(2012, "imperial", messages)).toBe("1.25 myl");
  });

  it("takes each area symbol from the catalog", () => {
    const messages = new FakeMessageCatalog({
      overrides: {
        "units.symbol.squareMeter": "m2",
        "units.symbol.hectare": "hek",
        "units.symbol.squareKilometer": "km2",
        "units.symbol.squareFoot": "vt2",
        "units.symbol.acre": "ak",
        "units.symbol.squareMile": "myl2",
      },
    });
    expect(formatArea(850, "metric", messages)).toBe("850 m2");
    expect(formatArea(12_500, "metric", messages)).toBe("1.25 hek");
    expect(formatArea(2_500_000, "metric", messages)).toBe("2.5 km2");
    expect(formatArea(100, "imperial", messages)).toBe("1,076 vt2");
    expect(formatArea(10_000, "imperial", messages)).toBe("2.47 ak");
    expect(formatArea(5_000_000, "imperial", messages)).toBe("1.93 myl2");
  });

  it("lets a language put the symbol first, or close up to the figure", () => {
    const symbolFirst = new FakeMessageCatalog({
      overrides: { "units.reading": "{symbol}\u00A0{number}" },
    });
    expect(formatDistance(1250, "metric", symbolFirst)).toBe("km\u00A01.25");
    expect(formatArea(12_500, "metric", symbolFirst)).toBe("ha\u00A01.25");
    const closeUp = new FakeMessageCatalog({
      overrides: { "units.reading": "{number}{symbol}" },
    });
    expect(formatDistance(850, "metric", closeUp)).toBe("850m");
  });

  it("writes the figure in the catalog's digits and separators", () => {
    const messages = new FakeMessageCatalog({ language: "de" });
    expect(formatDistance(1_234_567, "metric", messages)).toBe("1.235 km");
  });

  it("keeps English symbols and the figure-space-symbol order by default", () => {
    expect(formatDistance(850, "metric", EN)).toBe("850 m");
    expect(formatArea(850, "metric", EN)).toBe("850 m²");
  });
});

describe("the unit message keys", () => {
  it("are exactly the keys the unit tables hold, whichever way they drift", () => {
    const distanceKeys: Record<DistanceUnitMessageKey, true> = {
      "units.meter": true,
      "units.kilometer": true,
      "units.foot": true,
      "units.mile": true,
    };
    const areaKeys: Record<AreaUnitMessageKey, true> = {
      "units.squareMeter": true,
      "units.hectare": true,
      "units.squareKilometer": true,
      "units.squareFoot": true,
      "units.acre": true,
      "units.squareMile": true,
    };
    const distanceUnits: DistanceUnit[] = ["m", "km", "ft", "mi"];
    const areaUsed = [
      describeArea(850, "metric"),
      describeArea(12_500, "metric"),
      describeArea(5_000_000, "metric"),
      describeArea(50, "imperial"),
      describeArea(20_000, "imperial"),
      describeArea(5_000_000, "imperial"),
    ].map((described) => described.key);
    expect(
      new Set(
        distanceUnits.map((unit) => describeDistanceReading(1, unit).key),
      ),
    ).toEqual(new Set(Object.keys(distanceKeys)));
    expect(new Set(areaUsed)).toEqual(new Set(Object.keys(areaKeys)));
  });
});
