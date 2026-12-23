// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { FakeMapAdapter } from "@mapcairn/core";
import { describe, expect, it } from "vitest";
import { createFreeCenterReader, freeCenterPixelFor } from "./freeCenterTarget";

const CENTER = { lat: 10, lng: 20 };
const MEASURED = {
  layout: "panel",
  viewport: { width: 1000, height: 600 },
  panelEdge: 400,
} as const;
const UNMEASURED = { ...MEASURED, viewport: { width: 0, height: 0 } };

describe("freeCenterPixelFor", () => {
  it("is the middle of the free part of the map when the chrome has measured it", () => {
    expect(
      freeCenterPixelFor(MEASURED, new FakeMapAdapter(), CENTER, "ltr"),
    ).toEqual({ x: 700, y: 300 });
  });

  it("is the middle of the whole map before the chrome has measured", () => {
    const adapter = new FakeMapAdapter();
    expect(freeCenterPixelFor(UNMEASURED, adapter, CENTER, "ltr")).toEqual(
      adapter.project(CENTER),
    );
  });

  it("is null before the map has mounted, whatever the chrome says", () => {
    expect(freeCenterPixelFor(MEASURED, null, CENTER, "ltr")).toBeNull();
    expect(freeCenterPixelFor(UNMEASURED, null, CENTER, "ltr")).toBeNull();
  });
});

describe("createFreeCenterReader", () => {
  const GEOMETRY = {
    layout: "panel",
    viewport: { width: 1000, height: 600 },
    panelEdge: 400,
  } as const;
  const VIEW = { center: CENTER, zoom: 5, bearing: 0 };

  it("gives the pixel and the place under it", () => {
    const adapter = new FakeMapAdapter();
    const free = createFreeCenterReader().read(
      GEOMETRY,
      { adapter, view: VIEW },
      "ltr",
    );

    expect(free.pixel).toEqual({ x: 700, y: 300 });
    expect(free.position()).toEqual(adapter.unproject({ x: 700, y: 300 }));
  });

  it("gives the same object while the adapter and the pixel are the same, and a new one when either moves", () => {
    const adapter = new FakeMapAdapter();
    const reader = createFreeCenterReader();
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
      const reader = createFreeCenterReader();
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
    const free = createFreeCenterReader().read(
      GEOMETRY,
      { adapter: null, view: VIEW },
      "ltr",
    );

    expect(free.pixel).toBeNull();
    expect(free.position()).toBeNull();
  });
});
