// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
/**
 * When the map asks what is at a place, what opens, what is said, and when a
 * lookup in flight ends. The cases are the reference host's
 * (`packages/web/src/App.identify.test.tsx`).
 */
import {
  announceNoFeaturesHere,
  BUILT_IN_BASEMAP_CATALOGUE,
  createFakeServices,
} from "@mapcairn/core";
import { describe, expect, it, onTestFinished } from "vitest";
import {
  CENTRE,
  clickAt,
  PAGE_VIEW,
  type RecordingReader,
  testController,
} from "./controllerTestHarness";
import { createMapController } from "./createMapController";
import type { LookUpOutcome } from "./types";

/** A controller that no reader has connected to. */
function unconnected() {
  const controller = createMapController({
    services: createFakeServices(),
    basemaps: BUILT_IN_BASEMAP_CATALOGUE,
    pageView: PAGE_VIEW,
    pageBasemapId: null,
    centre: () => CENTRE,
  });
  onTestFinished(() => controller.dispose());
  return controller;
}

describe("with no reader connected", () => {
  it("asks nothing and opens nothing on a tap or the I key", async () => {
    const controller = unconnected();
    expect(() => controller.mapClick(clickAt(PLACE))).not.toThrow();
    expect(() => controller.identifyAtCentre()).not.toThrow();
    await settle();
    expect(controller.getState().sheetOpen).toBe(false);
  });

  it("closes an open sheet with one Escape, as there is no lookup to end", () => {
    const controller = unconnected();
    controller.toggleMapOptions();
    expect(controller.getState().sheetOpen).toBe(true);
    controller.escape();
    expect(controller.getState().sheetOpen).toBe(false);
  });
});

const PLACE = { lat: -34, lng: 18.5 };

/** Lets what a settled lookup does after it run. */
const settle = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

function answering(reader: RecordingReader, outcome: LookUpOutcome | null) {
  reader.answer = Promise.resolve(outcome);
}

/** A lookup that is waiting, and the function that ends it with an outcome. */
function waiting(reader: RecordingReader) {
  let end: (outcome: LookUpOutcome | null) => void = () => {};
  reader.answer = new Promise((resolve) => {
    end = resolve;
  });
  reader.lookingUp = true;
  return end;
}

describe("a tap on the plain map", () => {
  it("asks the raster layers what is at the tapped place", () => {
    const { controller, reader } = testController();
    controller.mapClick(clickAt(PLACE));
    expect(reader.lookedUp).toEqual([PLACE]);
    expect(reader.pixels).toEqual([{ x: 1, y: 2 }]);
  });

  it("asks nothing when a drawn feature is at the tap, which opens its own card", () => {
    const { controller, reader } = testController();
    reader.drawnHere = 1;
    controller.mapClick(clickAt(PLACE));
    expect(reader.lookedUp).toEqual([]);
  });

  it.each([
    ["measure", "toggleMeasure"],
    ["directions", "toggleDirections"],
    ["draw", "toggleDraw"],
  ] as const)("asks nothing while %s takes the taps", (_name, open) => {
    const { controller, reader } = testController();
    controller[open]();
    controller.mapClick(clickAt(PLACE));
    expect(reader.lookedUp).toEqual([]);
    expect(reader.pixels).toEqual([]);
  });

  it.each([
    ["a sheet", "toggleMapOptions"],
    ["a pin", "dropPinAtCentre"],
    ["search", "searchFocused"],
  ] as const)("asks while %s is open", (_name, open) => {
    const { controller, reader } = testController();
    controller[open]();
    controller.mapClick(clickAt(PLACE));
    expect(reader.lookedUp).toEqual([PLACE]);
  });

  it("opens the Layers section when the layers found something", async () => {
    const { controller, reader } = testController();
    answering(reader, { asked: 1, found: 1 });
    controller.mapClick(clickAt(PLACE));
    expect(controller.getState().sheetOpen).toBe(false);
    await settle();
    expect(controller.getState()).toMatchObject({
      sheetOpen: true,
      sheetSection: "layers",
    });
  });

  it.each([
    ["found nothing", { asked: 1, found: 0 }],
    ["had none to ask", { asked: 0, found: 0 }],
    ["was replaced or cancelled", null],
  ])("leaves the sheet closed when the lookup %s", async (_name, outcome) => {
    const { controller, reader } = testController();
    answering(reader, outcome);
    controller.mapClick(clickAt(PLACE));
    await settle();
    expect(controller.getState().sheetOpen).toBe(false);
    expect(reader.said).toEqual([]);
  });
});

describe("opening a card", () => {
  function sheetAt(detent: "peek" | "half" | "full") {
    const set = testController();
    set.controller.toggleMapOptions();
    set.controller.setDetent(detent);
    return set;
  }

  it("lifts a peeking sheet to where the card and the map share the screen", () => {
    const { controller } = sheetAt("peek");
    controller.featureTapped();
    expect(controller.getState()).toMatchObject({
      sheetSection: "layers",
      sheetDetent: "half",
    });
  });

  it("leaves a full sheet as it is", () => {
    const { controller } = sheetAt("full");
    controller.featureTapped();
    expect(controller.getState().sheetDetent).toBe("full");
  });

  it("moves to the Map options group when a tapped feature is opened from the settings sheet, and Escape returns focus to Map options", () => {
    const { controller } = testController();
    controller.toggleSettings();

    controller.featureTapped();

    expect(controller.getState()).toMatchObject({
      settingsOpen: false,
      mapOptionsOpen: true,
      sheetGroup: "map-options",
      sheetSection: "layers",
    });
    controller.escape();
    expect(controller.takeFocusReturn()).toEqual({ target: "map-options" });
  });

  it("opens the sheet from nothing", () => {
    const { controller } = testController();
    controller.featureTapped();
    expect(controller.getState()).toMatchObject({
      sheetOpen: true,
      sheetSection: "layers",
    });
  });

  it("brings a full sheet to the shared detent on Show on map", () => {
    const { controller } = sheetAt("full");
    controller.revealMap();
    expect(controller.getState().sheetDetent).toBe("half");
  });

  it("leaves a panel that is not the sheet as it was on Show on map", () => {
    const { controller } = testController();
    controller.toggleDirections();
    controller.revealMap();
    expect(controller.getState().directionsOpen).toBe(true);
  });
});

describe("the I key", () => {
  it("opens what is drawn at the centre, and asks nothing else", () => {
    const { controller, reader } = testController();
    reader.drawnHere = 2;
    controller.identifyAtCentre();
    expect(reader.openedAtCentre).toBe(1);
    expect(reader.lookedUp).toEqual([]);
    expect(controller.getState()).toMatchObject({
      sheetOpen: true,
      sheetSection: "layers",
    });
  });

  it.each([
    [190, -170],
    [180, -180],
    [-180, -180],
    [179.5, 179.5],
    [-190, 170],
    [540, -180],
    [-540, -180],
  ])(
    "asks the raster layers at the centre, wrapped to -180 up to 180: %d is asked as %d",
    (given, asked) => {
      const { controller, reader } = testController({
        centre: () => ({ lat: 10, lng: given }),
      });
      controller.identifyAtCentre();
      expect(reader.lookedUp).toHaveLength(1);
      expect(reader.lookedUp[0]?.lat).toBeCloseTo(10);
      expect(reader.lookedUp[0]?.lng).toBeCloseTo(asked);
    },
  );

  it("opens the Layers section when the layers found something", async () => {
    const { controller, reader } = testController();
    answering(reader, { asked: 1, found: 1 });
    controller.identifyAtCentre();
    await settle();
    expect(controller.getState().sheetSection).toBe("layers");
  });

  it("says nothing before the layers have answered, and nothing when they found nothing", async () => {
    const { controller, reader } = testController();
    const end = waiting(reader);
    controller.identifyAtCentre();
    await settle();
    expect(reader.said).toEqual([]);
    end({ asked: 1, found: 0 });
    await settle();
    expect(reader.said).toEqual([]);
  });

  it("says nothing is at the centre when no layer answers a tap, and keeps it", async () => {
    const { controller, reader } = testController();
    answering(reader, { asked: 0, found: 0 });
    controller.identifyAtCentre();
    await settle();
    expect(reader.said).toEqual([announceNoFeaturesHere()]);
    expect(reader.kept).toEqual([announceNoFeaturesHere()]);
  });

  it("says nothing when the lookup was cancelled", async () => {
    const { controller, reader } = testController();
    answering(reader, null);
    controller.identifyAtCentre();
    await settle();
    expect(reader.said).toEqual([]);
  });

  it.each([
    ["measure", "toggleMeasure"],
    ["directions", "toggleDirections"],
    ["draw", "toggleDraw"],
  ] as const)(
    "asks no raster layer while %s, and says nothing is at the centre, kept",
    (_name, open) => {
      const { controller, reader } = testController();
      controller[open]();
      controller.identifyAtCentre();
      expect(reader.lookedUp).toEqual([]);
      expect(reader.said).toEqual([announceNoFeaturesHere()]);
      expect(reader.kept).toEqual([announceNoFeaturesHere()]);
    },
  );

  it("does nothing while the map has no centre", () => {
    const { controller, reader } = testController({ centre: () => null });
    controller.identifyAtCentre();
    expect(reader.lookedUp).toEqual([]);
    expect(reader.said).toEqual([]);
  });
});

describe("ending a lookup", () => {
  it("is what Escape does first: nothing closes on that press, and the next closes", () => {
    const { controller, reader } = testController();
    controller.toggleMapOptions();
    waiting(reader);
    controller.escape();
    expect(reader.cancels).toBeGreaterThan(0);
    expect(controller.getState().sheetOpen).toBe(true);
    reader.lookingUp = false;
    controller.escape();
    expect(controller.getState().sheetOpen).toBe(false);
  });

  it("leaves Escape to close the surface when no lookup was waiting", () => {
    const { controller } = testController();
    controller.toggleSettings();
    controller.escape();
    expect(controller.getState().sheetOpen).toBe(false);
  });

  it("is what a long press does before it drops the pin", () => {
    const { controller, reader } = testController();
    // With a pin's place already open, a second pin changes no surface, so
    // the long press itself is what ends the lookup.
    controller.dropPinAtCentre();
    const before = reader.cancels;
    controller.longPress(PLACE);
    expect(reader.cancels).toBe(before + 1);
    expect(controller.getState().pin).toEqual(PLACE);
  });

  it.each([
    ["Map options", "toggleMapOptions"],
    ["Settings", "toggleSettings"],
    ["measure", "toggleMeasure"],
    ["directions", "toggleDirections"],
    ["draw", "toggleDraw"],
    ["search", "searchFocused"],
    ["a pin", "dropPinAtCentre"],
  ] as const)("is what opening %s does", (_name, open) => {
    const { controller, reader } = testController();
    const before = reader.cancels;
    controller[open]();
    expect(reader.cancels).toBeGreaterThan(before);
  });

  it("is not what a change that leaves the surface does", () => {
    const { controller, reader } = testController();
    controller.toggleMapOptions();
    const before = reader.cancels;
    controller.setDetent("full");
    controller.setSheetModal(true);
    expect(reader.cancels).toBe(before);
  });
});
