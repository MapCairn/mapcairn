// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { FakeMapAdapter } from "@mapcairn/core";
import { renderHook } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { testChromeLayout } from "../../chrome/MapChrome/chromeTestHarness";
import { useFreeCentre } from "./useFreeCentre";

/** What the chrome reports before it has measured the map. */
const UNMEASURED = testChromeLayout({ viewport: { width: 0, height: 0 } });
const VIEW = { center: { lat: 12, lng: 34 }, zoom: 5, bearing: 0 };

describe("useFreeCentre", () => {
  it("falls back to where the map's own view centre is on screen before the chrome has measured", () => {
    const adapter = new FakeMapAdapter();
    const project = vi
      .spyOn(adapter, "project")
      .mockReturnValue({ x: 7, y: 9 });

    const { result } = renderHook(() =>
      useFreeCentre(UNMEASURED, { adapter, view: VIEW }, "ltr"),
    );

    expect(project).toHaveBeenCalledWith(VIEW.center);
    expect(result.current.pixel).toEqual({ x: 7, y: 9 });
  });

  it("has no pixel and no position before the map has mounted", () => {
    const { result } = renderHook(() =>
      useFreeCentre(UNMEASURED, { adapter: null, view: VIEW }, "ltr"),
    );

    expect(result.current.pixel).toBeNull();
    expect(result.current.position()).toBeNull();
  });

  it("puts the middle of what is free on the side away from the panel, whichever way the page reads", () => {
    const adapter = new FakeMapAdapter();
    const panel = testChromeLayout({
      layout: "panel",
      viewport: { width: 1000, height: 600 },
      panelEdge: 400,
    });
    const centre = (direction: "ltr" | "rtl") =>
      renderHook(() => useFreeCentre(panel, { adapter, view: VIEW }, direction))
        .result.current.pixel?.x;

    expect(centre("ltr")).toBe(700);
    expect(centre("rtl")).toBe(300);
  });
});
