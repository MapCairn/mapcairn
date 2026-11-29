// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
/**
 * When drawing and directions open and close, what a click on the map means
 * under each tool, and when an unfinished shape is dropped. The cases are the
 * reference host's (`packages/web/src/App.test.tsx`).
 */
import { describe, expect, it } from "vitest";
import {
  clickAt,
  recordingReader,
  testController,
} from "./controllerTestHarness";

const PLACE = { lat: -34, lng: 18.5 };

function drawing() {
  const set = testController();
  set.controller.toggleDraw();
  return set;
}

describe("a click on the map", () => {
  it.each([
    ["no tool", [], { points: 0, drawn: 0, stops: 0 }],
    ["measure", ["toggleMeasure"], { points: 1, drawn: 0, stops: 0 }],
    ["draw", ["toggleDraw"], { points: 0, drawn: 1, stops: 0 }],
    ["directions", ["toggleDirections"], { points: 0, drawn: 0, stops: 1 }],
    [
      "settings over draw",
      ["toggleDraw", "toggleSettings"],
      { points: 0, drawn: 0, stops: 0 },
    ],
    ["a pin's place", ["dropPinAtCentre"], { points: 0, drawn: 0, stops: 0 }],
    ["search", ["searchFocused"], { points: 0, drawn: 0, stops: 0 }],
  ] as const)(
    "with %s goes where that surface sends it",
    (_name, steps, given) => {
      const { controller, reader } = testController();
      for (const step of steps) {
        controller[step]();
      }
      controller.mapClick(clickAt(PLACE));
      expect({
        points: reader.points.length,
        drawn: reader.drawn.length,
        stops: reader.stops.length,
      }).toEqual(given);
    },
  );

  it("gives the drawing the whole click, with the pixel it was at", () => {
    const { controller, reader } = drawing();
    controller.mapClick(clickAt(PLACE));
    expect(reader.drawn).toEqual([clickAt(PLACE)]);
  });

  it("gives directions the position alone, so a stop gets no name", () => {
    const { controller, reader } = testController();
    controller.toggleDirections();
    controller.mapClick(clickAt(PLACE));
    expect(reader.stops).toEqual([[PLACE]]);
  });
});

describe("whether a tool takes the map's taps", () => {
  it.each([
    ["toggleMeasure", true],
    ["toggleDraw", true],
    ["toggleDirections", true],
    ["toggleSettings", false],
    ["searchFocused", false],
    ["dropPinAtCentre", false],
  ] as const)("is what %s says", (step, takes) => {
    const { controller } = testController();
    expect(controller.getState().takesTaps).toBe(false);
    controller[step]();
    expect(controller.getState().takesTaps).toBe(takes);
  });

  it("is no longer so under a sheet opened over the tool", () => {
    const { controller } = drawing();
    controller.toggleSettings();
    expect(controller.getState().takesTaps).toBe(false);
  });
});

describe("drawing", () => {
  it("opens and closes with its button, and says it is open", () => {
    const { controller } = drawing();
    expect(controller.getState()).toMatchObject({
      drawing: true,
      sheetOpen: false,
    });
    controller.toggleDraw();
    expect(controller.getState().drawing).toBe(false);
  });

  it.each([
    ["Done", "finishDraw" as const],
    ["Escape", "escape" as const],
    ["Draw pressed again", "toggleDraw" as const],
    ["measuring taking over", "toggleMeasure" as const],
    ["directions taking over", "toggleDirections" as const],
    ["search taking over", "searchFocused" as const],
  ])("drops an unfinished shape, once, on %s", (_name, end) => {
    const { controller, reader } = drawing();
    expect(reader.discarded).toBe(0);
    controller[end]();
    expect(controller.getState().drawing).toBe(false);
    expect(reader.discarded).toBe(1);
    controller.toggleSettings();
    controller.closeSheet();
    expect(reader.discarded).toBe(1);
  });

  it.each(["finishDraw" as const, "escape" as const, "toggleDraw" as const])(
    "returns focus to Draw after %s",
    (end) => {
      const { controller } = drawing();
      controller[end]();
      expect(controller.takeFocusReturn()).toEqual({ target: "draw" });
    },
  );

  it.each(["finishDraw" as const, "escape" as const, "toggleDraw" as const])(
    "returns focus to Draw after %s, even when a sheet was opened over it and closed",
    (end) => {
      const { controller } = drawing();
      controller.openShapes();
      controller.closeSheet();
      expect(controller.takeFocusReturn()).toEqual({ target: "draw-shapes" });
      controller[end]();
      expect(controller.takeFocusReturn()).toEqual({ target: "draw" });
    },
  );

  it("drops nothing when it was never open", () => {
    const { controller, reader } = testController();
    controller.toggleSettings();
    controller.closeSheet();
    controller.toggleMeasure();
    controller.finishDraw();
    expect(reader.discarded).toBe(0);
  });

  it.each(["toggleSettings" as const, "toggleMapOptions" as const])(
    "keeps the shape under a sheet opened with %s, and returns to the tool with focus on Shapes",
    (open) => {
      const { controller, reader } = drawing();
      controller[open]();
      expect(controller.getState()).toMatchObject({
        drawing: false,
        sheetOpen: true,
      });
      controller.escape();
      expect(controller.getState().drawing).toBe(true);
      expect(controller.takeFocusReturn()).toEqual({ target: "draw-shapes" });
      expect(reader.discarded).toBe(0);
    },
  );

  it("resumes after switching from Settings to Map options too", () => {
    const { controller, reader } = drawing();
    controller.toggleSettings();
    controller.toggleMapOptions();
    controller.closeSheet();
    expect(controller.getState().drawing).toBe(true);
    expect(controller.takeFocusReturn()).toEqual({ target: "draw-shapes" });
    expect(reader.discarded).toBe(0);
  });

  it("opens the Map options sheet on Shapes, over the drawing", () => {
    const { controller, reader } = drawing();
    controller.openShapes();
    expect(controller.getState()).toMatchObject({
      sheetOpen: true,
      sheetSection: "shapes",
      sheetGroup: "map-options",
      mapOptionsOpen: true,
      settingsOpen: false,
    });
    controller.escape();
    expect(controller.getState().drawing).toBe(true);
    expect(controller.takeFocusReturn()).toEqual({ target: "draw-shapes" });
    expect(reader.discarded).toBe(0);
  });

  it("returns to the drawing when Draw is pressed with the sheet open", () => {
    const { controller, reader } = drawing();
    controller.toggleSettings();
    controller.toggleDraw();
    expect(controller.getState()).toMatchObject({
      drawing: true,
      sheetOpen: false,
    });
    expect(reader.discarded).toBe(0);
  });

  it("drops the shape when the sheet over it gives way to another tool", () => {
    const { controller, reader } = drawing();
    controller.toggleSettings();
    controller.toggleMeasure();
    expect(reader.discarded).toBe(1);
  });

  it("keeps drawing under a dropped pin, which asks for no focus", () => {
    const { controller, reader } = drawing();
    controller.dropPin(PLACE);
    expect(controller.getState()).toMatchObject({
      drawing: true,
      sheetOpen: false,
      pin: PLACE,
      pinFocusRequest: 0,
    });
    expect(reader.discarded).toBe(0);
  });

  it("does not drop the measurement's points, nor measuring the shape", () => {
    const { controller, reader } = drawing();
    controller.finishDraw();
    expect(reader.cleared).toBe(0);
    controller.toggleMeasure();
    controller.finishMeasure();
    expect(reader.discarded).toBe(1);
    expect(reader.cleared).toBe(1);
  });

  it("tells a reader that has disconnected nothing", () => {
    const { controller, reader } = testController();
    const second = recordingReader();
    controller.connect(second)();
    controller.toggleDraw();
    controller.mapClick(clickAt(PLACE));
    controller.finishDraw();
    controller.toggleDirections();
    controller.mapClick(clickAt(PLACE));
    expect(second.drawn).toEqual([]);
    expect(second.stops).toEqual([]);
    expect(second.discarded).toBe(0);
    expect(reader.drawn).toEqual([]);
  });
});

describe("directions", () => {
  it("opens the sheet in its own group, at the half height, with no sheet button expanded", () => {
    const { controller } = testController();
    controller.toggleDirections();
    expect(controller.getState()).toMatchObject({
      directionsOpen: true,
      sheetOpen: true,
      sheetGroup: "directions",
      sheetDetent: "half",
      mapOptionsOpen: false,
      settingsOpen: false,
    });
  });

  it("opens at the half height again after its panel was resized, and keeps a new height while open", () => {
    const { controller } = testController();
    controller.toggleDirections();
    controller.setDetent("full");
    expect(controller.getState().sheetDetent).toBe("full");
    controller.toggleDirections();
    controller.toggleDirections();
    expect(controller.getState().sheetDetent).toBe("half");
  });

  it("is modal when its sheet says so, and not once it has closed", () => {
    const { controller } = testController();
    controller.toggleDirections();
    controller.setSheetModal(true);
    expect(controller.getState().sheetModal).toBe(true);
    controller.closeSheet();
    expect(controller.getState().sheetModal).toBe(false);
  });

  it.each([
    ["its button", "toggleDirections" as const],
    ["Close", "closeSheet" as const],
    ["Escape", "escape" as const],
  ])(
    "closes with %s, keeping its title while the sheet slides away, with focus on Directions",
    (_name, end) => {
      const { controller } = testController();
      controller.toggleDirections();
      controller[end]();
      expect(controller.getState()).toMatchObject({
        directionsOpen: false,
        sheetOpen: false,
        sheetGroup: "directions",
      });
      expect(controller.takeFocusReturn()).toEqual({ target: "directions" });
    },
  );

  it("gives way to Settings, which returns focus to Settings", () => {
    const { controller } = testController();
    controller.toggleDirections();
    controller.toggleSettings();
    expect(controller.getState()).toMatchObject({
      directionsOpen: false,
      sheetGroup: "settings",
      settingsOpen: true,
    });
    controller.escape();
    expect(controller.getState().sheetOpen).toBe(false);
    expect(controller.takeFocusReturn()).toEqual({ target: "settings" });
  });

  it("stays open under a dropped pin, which asks for no focus", () => {
    const { controller } = testController();
    controller.toggleDirections();
    controller.dropPin(PLACE);
    expect(controller.getState()).toMatchObject({
      directionsOpen: true,
      sheetGroup: "directions",
      pin: PLACE,
      pinFocusRequest: 0,
    });
  });
});

describe("the shapes of a shared link", () => {
  it("are what the link held when the map was made, read once", () => {
    const { controller, services } = testController({
      link: { shapes: "p8-qqxB.s8~sA" },
    });
    services.fakes.url.write({ shapes: "another" });
    expect(controller.linkedShapes).toBe("p8-qqxB.s8~sA");
  });

  it("are none when the link held none", () => {
    expect(testController().controller.linkedShapes).toBeUndefined();
  });
});
