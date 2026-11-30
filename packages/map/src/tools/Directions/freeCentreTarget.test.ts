// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { FakeMapAdapter } from "@mapcairn/core";
import { describe, expect, it } from "vitest";
import { freeCentrePixel, freeCentrePosition } from "./freeCentreTarget";

const CENTRE = { lat: 10, lng: 20 };

describe("freeCentrePixel", () => {
  it("is the middle of the free part of the map when the chrome has measured it", () => {
    const adapter = new FakeMapAdapter();
    expect(freeCentrePixel(adapter, { x: 195, y: 200 }, CENTRE)).toEqual({
      x: 195,
      y: 200,
    });
  });

  it("is the middle of the whole map before the chrome has measured", () => {
    const adapter = new FakeMapAdapter();
    expect(freeCentrePixel(adapter, null, CENTRE)).toEqual(
      adapter.project(CENTRE),
    );
  });

  it("is null before the map has mounted, whatever the chrome says", () => {
    expect(freeCentrePixel(null, { x: 1, y: 2 }, CENTRE)).toBeNull();
    expect(freeCentrePixel(null, null, CENTRE)).toBeNull();
  });
});

describe("freeCentrePosition", () => {
  it("is the place under the pixel", () => {
    const adapter = new FakeMapAdapter();
    expect(freeCentrePosition(adapter, { x: 195, y: 200 })).toEqual(
      adapter.unproject({ x: 195, y: 200 }),
    );
  });

  it("is null before the map has mounted or without a pixel", () => {
    expect(freeCentrePosition(null, { x: 1, y: 2 })).toBeNull();
    expect(freeCentrePosition(new FakeMapAdapter(), null)).toBeNull();
  });
});
