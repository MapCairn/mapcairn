// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { describe, expect, it } from "vitest";
import { testController } from "./controllerTestHarness";

describe("surfaces", () => {
  it("starts with nothing open", () => {
    const { controller } = testController();
    expect(controller.getState()).toMatchObject({
      sheetOpen: false,
      sheetModal: false,
      mapOptionsOpen: false,
      settingsOpen: false,
      measuring: false,
      pin: null,
      sheetGroup: "map-options",
    });
  });

  it("keeps one surface open at a time", () => {
    const { controller } = testController();
    controller.toggleMapOptions();
    expect(controller.getState()).toMatchObject({
      sheetOpen: true,
      mapOptionsOpen: true,
      sheetSection: "basemap",
      sheetDetent: "half",
    });
    controller.toggleMeasure();
    expect(controller.getState()).toMatchObject({
      sheetOpen: false,
      mapOptionsOpen: false,
      measuring: true,
    });
    controller.searchFocused();
    expect(controller.getState().measuring).toBe(false);
    expect(controller.getState().surface.surface).toBe("search");
    controller.searchBlurred();
    expect(controller.getState().surface.surface).toBe("none");
  });

  it("switches between the two sheets without closing, and closes the one pressed again", () => {
    const { controller } = testController();
    controller.toggleSettings();
    expect(controller.getState()).toMatchObject({
      settingsOpen: true,
      mapOptionsOpen: false,
      sheetSection: "settings",
      sheetGroup: "settings",
    });
    controller.toggleMapOptions();
    expect(controller.getState()).toMatchObject({
      settingsOpen: false,
      mapOptionsOpen: true,
      sheetGroup: "map-options",
    });
    controller.toggleMapOptions();
    expect(controller.getState().sheetOpen).toBe(false);
    controller.toggleSettings();
    controller.toggleSettings();
    expect(controller.getState().sheetOpen).toBe(false);
  });

  it("keeps the Settings title while the sheet closes", () => {
    const { controller } = testController();
    controller.toggleSettings();
    controller.closeSheet();
    expect(controller.getState()).toMatchObject({
      sheetOpen: false,
      sheetGroup: "settings",
    });
  });

  it("is modal only while an open sheet says so", () => {
    const { controller } = testController();
    controller.toggleMapOptions();
    controller.setDetent("full");
    controller.setSheetModal(true);
    expect(controller.getState()).toMatchObject({
      sheetDetent: "full",
      sheetModal: true,
    });
    // The render that closes the sheet also stops the background being inert.
    controller.closeSheet();
    expect(controller.getState().sheetModal).toBe(false);
  });

  it("opens each sheet at half, whatever it was left at", () => {
    const { controller } = testController();
    controller.toggleMapOptions();
    controller.setDetent("peek");
    controller.closeSheet();
    controller.toggleMapOptions();
    expect(controller.getState().sheetDetent).toBe("half");
  });
});

describe("focus return", () => {
  it("names the opener once after an explicit close, then nothing", () => {
    const { controller } = testController();
    controller.toggleSettings();
    expect(controller.takeFocusReturn()).toBeUndefined();
    controller.escape();
    expect(controller.takeFocusReturn()).toEqual({ target: "settings" });
    expect(controller.takeFocusReturn()).toBeUndefined();
  });

  it.each([
    ["Close", "closeSheet" as const],
    ["Escape", "escape" as const],
    ["the button pressed again", "toggleMapOptions" as const],
  ])("returns to Map options after %s", (_name, close) => {
    const { controller } = testController();
    controller.toggleMapOptions();
    controller[close]();
    expect(controller.takeFocusReturn()).toEqual({ target: "map-options" });
  });

  it("returns to the button of the sheet last switched to", () => {
    const { controller } = testController();
    controller.toggleSettings();
    controller.toggleMapOptions();
    controller.escape();
    expect(controller.takeFocusReturn()).toEqual({ target: "map-options" });
  });

  it("does not move focus when a surface closes because another opened", () => {
    const { controller } = testController();
    controller.toggleMapOptions();
    controller.toggleMeasure();
    expect(controller.takeFocusReturn()).toBeUndefined();
  });

  it("returns nowhere when Escape finds nothing open", () => {
    const { controller } = testController();
    controller.escape();
    expect(controller.takeFocusReturn()).toBeUndefined();
  });

  it("returns to Measure when Done ends the measurement", () => {
    const { controller } = testController();
    controller.toggleMeasure();
    controller.finishMeasure();
    expect(controller.takeFocusReturn()).toEqual({ target: "measure" });
  });
});
