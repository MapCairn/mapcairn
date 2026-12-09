// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { announcePinCleared, announcePinDropped } from "@mapcairn/core";
import { describe, expect, it } from "vitest";
import {
  CENTRE,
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

  it("marks a place quietly: no sheet, no announcement and no request for focus", () => {
    const { controller, reader } = testController();
    controller.markPlace(PLACE);
    expect(controller.getState()).toMatchObject({
      pin: PLACE,
      sheetOpen: false,
      pinFocusRequest: 0,
    });
    expect(reader.said).toEqual([]);
  });

  it("replaces a dropped pin when a place is marked, and can be cleared like it", () => {
    const { controller } = testController();
    controller.dropPin(PLACE);
    controller.markPlace(CENTRE);
    expect(controller.getState().pin).toEqual(CENTRE);
    controller.clearPin();
    expect(controller.getState().pin).toBeNull();
  });

  it("keeps an open pin card, now on the place that was marked, and asks for no more focus", () => {
    const { controller } = testController();
    controller.dropPin(PLACE);
    controller.markPlace(CENTRE);
    expect(controller.getState()).toMatchObject({
      pin: CENTRE,
      sheetOpen: true,
      sheetSection: "pin",
      pinFocusRequest: 1,
    });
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

  it("leaves drawing open, opens no card and asks for no focus", () => {
    const { controller, reader } = testController();
    controller.toggleDraw();
    controller.dropPin(PLACE);
    expect(controller.getState()).toMatchObject({
      pin: PLACE,
      drawing: true,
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
    expect(controller.getState().pin).toBeNull();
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

  it("clears a pin from the place that put it there, and says so", () => {
    const { controller, reader } = testController();
    controller.markPlace(PLACE);
    controller.clearPlace(PLACE);
    expect(controller.getState().pin).toBeNull();
    expect(reader.said).toEqual([announcePinCleared()]);
  });

  it("leaves a pin that was removed, and says nothing", () => {
    const { controller, reader } = testController();
    controller.markPlace(PLACE);
    controller.clearPin();
    reader.said.length = 0;
    controller.clearPlace(PLACE);
    expect(reader.said).toEqual([]);
  });

  it("leaves a different pin dropped since, and says nothing", () => {
    const { controller, reader } = testController();
    controller.markPlace(PLACE);
    controller.dropPin(CENTRE);
    reader.said.length = 0;
    controller.clearPlace(PLACE);
    expect(controller.getState().pin).toEqual(CENTRE);
    expect(reader.said).toEqual([]);
  });
});
