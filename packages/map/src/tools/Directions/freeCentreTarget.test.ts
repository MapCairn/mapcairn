// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { FakeMapAdapter } from "@mapcairn/core";
import { describe, expect, it } from "vitest";
import { createFreeCentreReader, freeCentrePixelFor } from "./freeCentreTarget";

const CENTRE = { lat: 10, lng: 20 };
const MEASURED = {
  layout: "panel",
  viewport: { width: 1000, height: 600 },
  panelEdge: 400,
} as const;
const UNMEASURED = { ...MEASURED, viewport: { width: 0, height: 0 } };

describe("freeCentrePixelFor", () => {
  it("is the middle of the free part of the map when the chrome has measured it", () => {
    expect(
      freeCentrePixelFor(MEASURED, new FakeMapAdapter(), CENTRE, "ltr"),
    ).toEqual({ x: 700, y: 300 });
  });

  it("is the middle of the whole map before the chrome has measured", () => {
    const adapter = new FakeMapAdapter();
    expect(freeCentrePixelFor(UNMEASURED, adapter, CENTRE, "ltr")).toEqual(
      adapter.project(CENTRE),
    );
  });

  it("is null before the map has mounted, whatever the chrome says", () => {
    expect(freeCentrePixelFor(MEASURED, null, CENTRE, "ltr")).toBeNull();
    expect(freeCentrePixelFor(UNMEASURED, null, CENTRE, "ltr")).toBeNull();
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
