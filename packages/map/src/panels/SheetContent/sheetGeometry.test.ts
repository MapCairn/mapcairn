// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { describe, expect, it } from "vitest";
import { createChromeSession } from "../../chrome/MapChrome";
import { sheetGeometryOf } from "./sheetGeometry";

const MEASURED = {
  ...createChromeSession({ modal: false }).getState(),
  layout: "panel" as const,
  width: 1280,
  height: 720,
  panelEdge: 412,
  mapKeyClearance: 96,
};

describe("sheetGeometryOf", () => {
  it("is where the chrome covers the map, on the side the page's direction puts the panel", () => {
    expect(sheetGeometryOf(MEASURED, "rtl").geometry).toEqual({
      layout: "panel",
      viewport: { width: 1280, height: 720 },
      panelEdge: 412,
      direction: "rtl",
    });
    expect(sheetGeometryOf(MEASURED, "ltr").geometry.direction).toBe("ltr");
  });

  it("says how far up the map key reaches, or that it does not show", () => {
    expect(sheetGeometryOf(MEASURED, "ltr").mapKeyClearance).toBe(96);
    expect(
      sheetGeometryOf({ ...MEASURED, mapKeyClearance: null }, "ltr")
        .mapKeyClearance,
    ).toBeNull();
  });
});
