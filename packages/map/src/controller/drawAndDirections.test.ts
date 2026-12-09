// SPDX-License-Identifier: Apache-2.0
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
    ["no tool", [], { drawn: 0, stops: 0 }],
    ["draw", ["toggleDraw"], { drawn: 1, stops: 0 }],
    ["directions", ["toggleDirections"], { drawn: 0, stops: 1 }],
    [
      "settings over draw",
      ["toggleDraw", "toggleSettings"],
      { drawn: 0, stops: 0 },
    ],
    ["a pin's place", ["dropPinAtCentre"], { drawn: 0, stops: 0 }],
    ["search", ["searchFocused"], { drawn: 0, stops: 0 }],
  ] as const)(
    "with %s goes where that surface sends it",
    (_name, steps, given) => {
      const { controller, reader } = testController();
      for (const step of steps) {
        controller[step]();
      }
      controller.mapClick(clickAt(PLACE));
      expect({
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

  describe("on a finished shape with no tool open", () => {
    it("selects the shape and opens Draw on it, and looks up no layer feature", () => {
      const { controller, reader } = testController();
      reader.shapeHere = true;
      controller.mapClick(clickAt(PLACE));
      expect(reader.shapePixels).toEqual([clickAt(PLACE).point]);
      expect(controller.getState().surface.surface).toBe("draw");
      expect(reader.pixels).toEqual([]);
      expect(reader.lookedUp).toEqual([]);
      expect(reader.drawn).toEqual([]);
    });

    it("leaves the click to the layers where there is no shape", () => {
      const { controller, reader } = testController();
      controller.mapClick(clickAt(PLACE));
      expect(reader.shapePixels).toEqual([clickAt(PLACE).point]);
      expect(controller.getState().surface.surface).toBe("none");
      expect(reader.lookedUp).toEqual([PLACE]);
    });

    it("is not asked while a tool that takes taps is open, which owns the click", () => {
      const { controller, reader } = testController();
      reader.shapeHere = true;
      controller.toggleDirections();
      controller.mapClick(clickAt(PLACE));
      expect(reader.shapePixels).toEqual([]);
      expect(controller.getState().surface.surface).toBe("directions");
    });

    it.each([
      ["Layers", "toggleMapOptions", "sheet"],
      ["Settings", "toggleSettings", "sheet"],
      ["search", "searchFocused", "search"],
      ["a pin's card", "dropPinAtCentre", "pin"],
    ] as const)(
      "does not replace %s, an open panel: the click goes to the layers as before",
      (_name, open, surface) => {
        const { controller, reader } = testController();
        reader.shapeHere = true;
        controller[open]();
        controller.mapClick(clickAt(PLACE));
        expect(controller.getState().surface.surface).toBe(surface);
        expect(reader.shapePixels).toEqual([]);
        expect(reader.lookedUp).toEqual([PLACE]);
      },
    );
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
    ["directions taking over", "toggleDirections" as const],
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

  it("opens the tool and leaves it open when asked to open it again, unlike the toggle", () => {
    const { controller, reader } = testController();
    controller.openDraw();
    controller.mapClick(clickAt(PLACE));
    controller.openDraw();
    expect(controller.getState().drawing).toBe(true);
    expect(reader.drawn).toEqual([clickAt(PLACE)]);
    expect(reader.discarded).toBe(0);
  });

  it("stays open, with its shape, while search is focused and left", () => {
    const { controller, reader } = drawing();
    controller.searchFocused();
    expect(controller.getState()).toMatchObject({
      drawing: true,
      takesTaps: true,
    });
    controller.mapClick(clickAt(PLACE));
    controller.searchBlurred();
    expect(controller.getState().drawing).toBe(true);
    expect(reader.drawn).toEqual([clickAt(PLACE)]);
    expect(reader.discarded).toBe(0);
  });

  it("stays open when a search result drops the pin", () => {
    const { controller, reader } = drawing();
    controller.searchFocused();
    controller.dropPin(PLACE);
    expect(controller.getState()).toMatchObject({
      drawing: true,
      pin: PLACE,
      sheetOpen: false,
    });
    expect(reader.discarded).toBe(0);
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

  describe("closeDraw, for a page that asked to close a measurement", () => {
    it("ends Draw as Done does, dropping what was not finished, and returns focus to Draw", () => {
      const { controller, reader } = drawing();
      controller.closeDraw();
      expect(controller.getState().surface.surface).toBe("none");
      expect(reader.discarded).toBe(1);
      expect(controller.takeFocusReturn()).toEqual({ target: "draw" });
    });

    it.each([
      ["Layers", "toggleMapOptions" as const],
      ["Settings", "toggleSettings" as const],
      ["directions", "toggleDirections" as const],
    ])(
      "leaves %s open and moves no focus when Draw is not the open tool",
      (_name, open) => {
        const { controller } = testController();
        controller[open]();
        const before = controller.getState().surface;
        controller.closeDraw();
        expect(controller.getState().surface).toEqual(before);
        expect(controller.takeFocusReturn()).toBeUndefined();
      },
    );

    it("leaves a sheet opened over Draw open", () => {
      const { controller } = drawing();
      controller.openShapes();
      controller.closeDraw();
      expect(controller.getState().sheetOpen).toBe(true);
    });

    it.each([
      ["twice", ["closeDraw", "closeDraw"]],
      ["after Done", ["finishDraw", "closeDraw"]],
      ["quietly after Done", ["finishDraw", "closeDrawQuietly"]],
    ] as const)(
      "drops once and leaves one focus return when called %s",
      (_name, calls) => {
        const { controller, reader } = drawing();
        for (const call of calls) {
          controller[call]();
        }
        expect(reader.discarded).toBe(1);
        expect(controller.takeFocusReturn()).toEqual({ target: "draw" });
        expect(controller.takeFocusReturn()).toBeUndefined();
      },
    );
  });

  describe("closeDrawQuietly, for a page that closes a measurement from its own control", () => {
    it("ends Draw and drops what was not finished but moves no focus", () => {
      const { controller, reader } = drawing();
      controller.closeDrawQuietly();
      expect(controller.getState().surface.surface).toBe("none");
      expect(reader.discarded).toBe(1);
      expect(controller.takeFocusReturn()).toBeUndefined();
    });

    it("does nothing when Draw is not the open tool, and leaves no focus return pending", () => {
      const { controller, reader } = testController();
      controller.toggleSettings();
      controller.closeDrawQuietly();
      expect(controller.getState().sheetOpen).toBe(true);
      expect(reader.discarded).toBe(0);
      controller.closeSheet();
      expect(controller.takeFocusReturn()).toBeDefined();
    });
  });

  it("drops nothing when it was never open", () => {
    const { controller, reader } = testController();
    controller.toggleSettings();
    controller.closeSheet();
    controller.toggleDirections();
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

  it("opens the Shapes sheet, the draw tool's own, over the drawing", () => {
    const { controller, reader } = drawing();
    controller.openShapes();
    expect(controller.getState()).toMatchObject({
      sheetOpen: true,
      sheetSection: "shapes",
      sheetGroup: "shapes",
      mapOptionsOpen: false,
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
    controller.toggleDirections();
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
