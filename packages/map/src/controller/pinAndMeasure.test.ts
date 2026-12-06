// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { announcePinCleared, announcePinDropped } from "@mapcairn/core";
import { describe, expect, it } from "vitest";
import {
  CENTRE,
  clickAt,
  recordingReader,
  testController,
} from "./controllerTestHarness";

const PLACE = { lat: -34, lng: 18.5 };

describe("the pin", () => {
  it("is dropped where asked, opens its place in the sheet and is announced", () => {
    const { controller, reader } = testController();
    controller.dropPin(PLACE);
    expect(controller.getState()).toMatchObject({
      pin: PLACE,
      sheetOpen: true,
      sheetSection: "pin",
      sheetDetent: "half",
      mapOptionsOpen: false,
      pinFocusRequest: 1,
    });
    expect(reader.said).toEqual([announcePinDropped(PLACE)]);
  });

  it("asks for focus again when another is dropped over it", () => {
    const { controller } = testController();
    controller.dropPin(PLACE);
    controller.dropPin(CENTRE);
    expect(controller.getState().pinFocusRequest).toBe(2);
  });

  it("is dropped at the centre of the map", () => {
    const { controller } = testController();
    controller.dropPinAtCentre();
    expect(controller.getState().pin).toEqual(CENTRE);
  });

  it("is dropped in the middle of what an open sheet leaves free", () => {
    const { controller, reader } = testController();
    reader.openCentre = PLACE;
    controller.toggleSettings();
    controller.dropPinAtCentre();
    expect(controller.getState().pin).toEqual(PLACE);
  });

  it("is dropped at the centre of the map while no sheet covers it", () => {
    const { controller, reader } = testController();
    reader.openCentre = PLACE;
    controller.dropPinAtCentre();
    expect(controller.getState().pin).toEqual(CENTRE);
  });

  it("is dropped at the centre of the map under a sheet whose free part is not known", () => {
    const { controller } = testController();
    controller.toggleSettings();
    controller.dropPinAtCentre();
    expect(controller.getState().pin).toEqual(CENTRE);
  });

  it("moves to the Map options group when dropped from the settings sheet", () => {
    const { controller } = testController();
    controller.toggleSettings();
    controller.dropPinAtCentre();
    expect(controller.getState()).toMatchObject({
      settingsOpen: false,
      sheetGroup: "map-options",
      sheetSection: "pin",
    });
    controller.escape();
    // The pin has no button of its own, so the reader focuses the map.
    expect(controller.takeFocusReturn()).toEqual({ target: "pin" });
  });

  it("leaves measuring open, opens no card and asks for no focus", () => {
    const { controller, reader } = testController();
    controller.toggleMeasure();
    controller.dropPin(PLACE);
    expect(controller.getState()).toMatchObject({
      pin: PLACE,
      measuring: true,
      sheetOpen: false,
      pinFocusRequest: 0,
    });
    expect(reader.said).toEqual([announcePinDropped(PLACE)]);
  });

  it("keeps the detent of its panel apart from the sheet's", () => {
    const { controller } = testController();
    controller.dropPin(PLACE);
    controller.setDetent("peek");
    expect(controller.getState().sheetDetent).toBe("peek");
    controller.dropPin(CENTRE);
    expect(controller.getState().sheetDetent).toBe("half");
  });

  it("is cleared with an announcement, closing its panel with focus to return", () => {
    const { controller, reader } = testController();
    controller.dropPin(PLACE);
    controller.clearPin();
    expect(controller.getState()).toMatchObject({
      pin: null,
      sheetOpen: false,
    });
    expect(controller.takeFocusReturn()).toEqual({ target: "pin" });
    expect(reader.said.at(-1)).toEqual(announcePinCleared());
  });

  it("is cleared from the open Map options sheet, which stays open", () => {
    const { controller } = testController();
    controller.dropPin(PLACE);
    controller.toggleMapOptions();
    controller.clearPin();
    expect(controller.getState()).toMatchObject({
      pin: null,
      mapOptionsOpen: true,
    });
    expect(controller.takeFocusReturn()).toBeUndefined();
  });

  it("does nothing at the centre of a map that is not drawing yet", () => {
    const { controller, reader } = testController({ centre: () => null });
    controller.dropPinAtCentre();
    controller.toggleMeasure();
    controller.addPointAtCentre();
    expect(controller.getState().pin).toBeNull();
    expect(reader.points).toEqual([]);
    expect(reader.said).toEqual([]);
  });

  it("tells a reader that has disconnected nothing", () => {
    const { controller, reader } = testController();
    const second = recordingReader();
    controller.connect(second)();
    controller.dropPin(PLACE);
    expect(second.said).toEqual([]);
    expect(reader.said).toEqual([]);
  });
});

describe("measuring", () => {
  it("opens the tool and leaves it open when asked to open it again, unlike the toggle", () => {
    const { controller, reader } = testController();
    controller.openMeasure();
    expect(controller.getState().measuring).toBe(true);
    controller.mapClick(clickAt(PLACE));
    controller.openMeasure();
    expect(controller.getState().measuring).toBe(true);
    expect(reader.cleared).toBe(0);
  });

  it("adds points from map clicks and from the centre only while measuring", () => {
    const { controller, reader } = testController();
    controller.mapClick(clickAt(PLACE));
    expect(reader.points).toEqual([]);
    controller.toggleMeasure();
    controller.mapClick(clickAt(PLACE));
    controller.addPointAtCentre();
    expect(reader.points).toEqual([PLACE, CENTRE]);
  });

  it.each([
    ["Done", "finishMeasure" as const],
    ["Escape", "escape" as const],
    ["Measure pressed again", "toggleMeasure" as const],
    ["search taking over", "searchFocused" as const],
  ])("loses the measurement on %s", (_name, end) => {
    const { controller, reader } = testController();
    controller.toggleMeasure();
    controller.mapClick(clickAt(PLACE));
    controller[end]();
    expect(controller.getState().measuring).toBe(false);
    expect(reader.points).toEqual([]);
    expect(reader.cleared).toBe(1);
  });

  it.each(["toggleSettings" as const, "toggleMapOptions" as const])(
    "keeps the points under a sheet opened with %s, and returns to the tool with focus on Measure",
    (open) => {
      const { controller, reader } = testController();
      controller.toggleMeasure();
      controller.mapClick(clickAt(PLACE));
      controller[open]();
      expect(controller.getState()).toMatchObject({
        measuring: false,
        sheetOpen: true,
      });
      controller.escape();
      expect(controller.getState().measuring).toBe(true);
      expect(controller.takeFocusReturn()).toEqual({ target: "measure" });
      expect(reader.points).toEqual([PLACE]);
      expect(reader.cleared).toBe(0);
    },
  );

  it("returns to the measurement when Measure is pressed with the sheet open", () => {
    const { controller, reader } = testController();
    controller.toggleMeasure();
    controller.mapClick(clickAt(PLACE));
    controller.toggleSettings();
    controller.toggleMeasure();
    expect(controller.getState()).toMatchObject({
      measuring: true,
      sheetOpen: false,
    });
    expect(reader.points).toEqual([PLACE]);
    expect(reader.cleared).toBe(0);
  });

  it("loses the measurement when the sheet over it gives way to another tool", () => {
    const { controller, reader } = testController();
    controller.toggleMeasure();
    controller.mapClick(clickAt(PLACE));
    controller.toggleSettings();
    controller.searchFocused();
    expect(reader.points).toEqual([]);
  });
});
