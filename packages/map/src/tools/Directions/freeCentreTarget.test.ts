// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { FakeMapAdapter } from "@mapcairn/core";
import { describe, expect, it } from "vitest";
import {
  createFreeCentreReader,
  freeCentrePixel,
  freeCentrePosition,
} from "./freeCentreTarget";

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

describe("createFreeCentreReader", () => {
  const GEOMETRY = {
    layout: "panel",
    viewport: { width: 1000, height: 600 },
    panelEdge: 400,
  } as const;
  const VIEW = { center: CENTRE, zoom: 5, bearing: 0 };

  it("gives the pixel and the place under it", () => {
    const adapter = new FakeMapAdapter();
    const free = createFreeCentreReader().read(
      GEOMETRY,
      { adapter, view: VIEW },
      "ltr",
    );

    expect(free.pixel).toEqual({ x: 700, y: 300 });
    expect(free.position()).toEqual(adapter.unproject({ x: 700, y: 300 }));
  });

  it("gives the same object while the adapter and the pixel are the same, and a new one when either moves", () => {
    const adapter = new FakeMapAdapter();
    const reader = createFreeCentreReader();
    const first = reader.read(GEOMETRY, { adapter, view: VIEW }, "ltr");

    const again = reader.read(
      GEOMETRY,
      { adapter, view: { ...VIEW, zoom: 6 } },
      "ltr",
    );
    expect(again).toBe(first);

    expect(reader.read(GEOMETRY, { adapter, view: VIEW }, "rtl")).not.toBe(
      first,
    );
    expect(
      reader.read(
        GEOMETRY,
        { adapter: new FakeMapAdapter(), view: VIEW },
        "ltr",
      ),
    ).not.toBe(first);
  });

  it.each([
    ["wider", { width: 1200, height: 600 }],
    ["taller", { width: 1000, height: 800 }],
  ])(
    "gives a new object when the free part of the map is %s",
    (_, viewport) => {
      const adapter = new FakeMapAdapter();
      const reader = createFreeCentreReader();
      const first = reader.read(GEOMETRY, { adapter, view: VIEW }, "ltr");

      const moved = reader.read(
        { ...GEOMETRY, viewport },
        { adapter, view: VIEW },
        "ltr",
      );

      expect(moved).not.toBe(first);
    },
  );

  it("has no pixel and no position before the map has mounted", () => {
    const free = createFreeCentreReader().read(
      GEOMETRY,
      { adapter: null, view: VIEW },
      "ltr",
    );

    expect(free.pixel).toBeNull();
    expect(free.position()).toBeNull();
  });
});
