// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { describe, expect, it } from "vitest";
import {
  feetToMeters,
  kilometersToMeters,
  metersToFeet,
  metersToKilometers,
  metersToMiles,
  milesToMeters,
  squareMetersToAcres,
  squareMetersToHectares,
  squareMetersToSquareFeet,
  squareMetersToSquareKilometers,
  squareMetersToSquareMiles,
} from "./index";

describe("distance conversions", () => {
  it("converts meters to feet", () => {
    expect(metersToFeet(0.3048)).toBeCloseTo(1, 10);
    expect(metersToFeet(100)).toBeCloseTo(328.084, 3);
  });

  it("converts meters to miles", () => {
    expect(metersToMiles(1609.344)).toBeCloseTo(1, 10);
  });

  it("converts meters to kilometers", () => {
    expect(metersToKilometers(1250)).toBe(1.25);
  });
});

describe("conversions to meters", () => {
  it("converts kilometers, feet and miles to meters", () => {
    expect(kilometersToMeters(1.25)).toBe(1250);
    expect(feetToMeters(1)).toBe(0.3048);
    expect(milesToMeters(1)).toBe(1609.344);
  });
});

describe("area conversions", () => {
  it("converts square meters to square feet", () => {
    expect(squareMetersToSquareFeet(0.09290304)).toBeCloseTo(1, 10);
    expect(squareMetersToSquareFeet(1)).toBeCloseTo(10.7639, 4);
  });

  it("converts square meters to acres", () => {
    expect(squareMetersToAcres(4046.8564224)).toBeCloseTo(1, 10);
  });

  it("converts square meters to square miles", () => {
    expect(squareMetersToSquareMiles(2_589_988.110336)).toBeCloseTo(1, 10);
  });

  it("converts square meters to hectares", () => {
    expect(squareMetersToHectares(25_000)).toBe(2.5);
  });

  it("converts square meters to square kilometers", () => {
    expect(squareMetersToSquareKilometers(2_500_000)).toBe(2.5);
  });
});
