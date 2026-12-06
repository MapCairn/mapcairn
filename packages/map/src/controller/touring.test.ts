// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import {
  announceTourSkipped,
  createFakeServices,
  type LayersUrlState,
  MemorySettingsStore,
  message,
  type TourStep,
  textOrMessage,
} from "@mapcairn/core";
import { describe, expect, it, vi } from "vitest";
import { testController } from "./controllerTestHarness";

const VERSION = 2;

const STEPS: readonly TourStep[] = [
  {
    id: "turn-on-a-layer",
    heading: "app.tour.layers.heading",
    text: "app.tour.layers.text",
    advance: { kind: "layer-on" },
    target: "map-options",
    opens: "layers",
  },
  {
    id: "map-shape",
    heading: "app.tour.mapShape.heading",
    text: "app.tour.mapShape.text",
    advance: { kind: "projection-changed" },
    target: "settings",
  },
  {
    id: "search",
    heading: "app.tour.search.heading",
    text: "app.tour.search.text",
    advance: { kind: "surface", surface: "search" },
    target: "search",
  },
];
const TOUR = { steps: STEPS, version: VERSION };

const layersOn = (...ids: string[]): LayersUrlState => ({
  enabled: ids,
  controls: {},
});

/** What the controller says on moving to a step, in the active language's words. */
function stepAnnouncement(step: number) {
  const following = STEPS[step] as TourStep;
  return message("tools.tour.stepAnnouncement", {
    progress: message("tools.tour.progress", {
      step: step + 1,
      total: STEPS.length,
    }),
    heading: textOrMessage(following.heading),
    text: textOrMessage(following.text),
  });
}

/** A controller whose first visit is offered the tour. */
function firstVisit() {
  return testController({ tour: TOUR });
}

describe("the first-visit tour is offered", () => {
  it("as the welcome card on a first visit, which is not yet answered", () => {
    const { controller, services } = firstVisit();
    expect(controller.getState().tour).toMatchObject({
      state: { status: "welcome" },
      step: null,
      focusRequest: 0,
    });
    expect(services.settings.get().tourSeen).toBeNull();
  });

  it("not at all when the page gave no tour", () => {
    const { controller, services, reader } = testController();
    controller.toggleSettings();
    controller.takeTour();
    controller.startTour();
    controller.nextTourStep();
    controller.skipTour();
    controller.closeTour();
    expect(controller.getState().tour.state.status).toBe("off");
    expect(controller.getState().settingsOpen).toBe(true);
    expect(services.settings.get().tourSeen).toBeNull();
    expect(reader.said).toEqual([]);
  });

  it("not to a visitor who answered this version, but to one who answered an older one", () => {
    const answered = createFakeServices();
    answered.settings.set({ tourSeen: VERSION });
    expect(
      testController({ services: answered, tour: TOUR }).controller.getState()
        .tour.state.status,
    ).toBe("off");

    const older = createFakeServices();
    older.settings.set({ tourSeen: VERSION - 1 });
    expect(
      testController({ services: older, tour: TOUR }).controller.getState().tour
        .state.status,
    ).toBe("welcome");
  });

  it.each([
    ["a view", { view: { center: { lat: 1, lng: 2 }, zoom: 7, bearing: 0 } }],
    ["layers", { layers: layersOn("rain") }],
    ["shapes", { shapes: "abc" }],
  ])("not on a shared link that carries %s", (_name, link) => {
    expect(
      testController({ link, tour: TOUR }).controller.getState().tour.state
        .status,
    ).toBe("off");
  });

  it("on a link that carries only a basemap", () => {
    expect(
      testController({
        link: { basemapId: "osm" },
        tour: TOUR,
      }).controller.getState().tour.state.status,
    ).toBe("welcome");
  });

  it("not when storage will forget the answer", () => {
    const forgetful = createFakeServices({
      settings: new MemorySettingsStore({ persistent: false }),
    });
    expect(
      testController({ services: forgetful, tour: TOUR }).controller.getState()
        .tour.state.status,
    ).toBe("off");
  });
});

describe("taking, skipping and closing the tour", () => {
  it("takes the tour: stores the version, starts the first step and asks for focus", () => {
    const { controller, services, reader } = firstVisit();
    controller.takeTour();
    expect(services.settings.get().tourSeen).toBe(VERSION);
    expect(controller.getState().tour).toMatchObject({
      state: { status: "running", step: 0, steps: STEPS.length },
      step: STEPS[0],
      focusRequest: 1,
    });
    expect(reader.said).toEqual([]);
  });

  it("skips: stores the version, closes the card and says so", () => {
    const { controller, services, reader } = firstVisit();
    controller.skipTour();
    expect(services.settings.get().tourSeen).toBe(VERSION);
    expect(controller.getState().tour.state.status).toBe("off");
    expect(reader.said).toEqual([announceTourSkipped()]);
  });

  it("skips from a step too", () => {
    const { controller, reader } = firstVisit();
    controller.takeTour();
    controller.skipTour();
    expect(controller.getState().tour.state.status).toBe("off");
    expect(reader.said).toEqual([announceTourSkipped()]);
  });

  it("goes to the next step on Next, with focus asked for, and to the ending after the last", () => {
    const { controller, reader } = firstVisit();
    controller.takeTour();
    controller.nextTourStep();
    expect(controller.getState().tour).toMatchObject({
      state: { status: "running", step: 1 },
      step: STEPS[1],
      focusRequest: 2,
    });
    controller.nextTourStep();
    controller.nextTourStep();
    expect(controller.getState().tour).toMatchObject({
      state: { status: "ended" },
      step: null,
    });
    expect(reader.said).toEqual([]);
  });

  it("ignores Next when no step is current", () => {
    const { controller } = firstVisit();
    controller.nextTourStep();
    expect(controller.getState().tour.state.status).toBe("welcome");
    expect(controller.getState().tour.focusRequest).toBe(0);
  });

  it("closes the ending card without a word", () => {
    const { controller, reader } = firstVisit();
    controller.takeTour();
    for (let step = 0; step < STEPS.length; step += 1) {
      controller.nextTourStep();
    }
    controller.closeTour();
    expect(controller.getState().tour.state.status).toBe("off");
    expect(reader.said).toEqual([]);
  });

  it("starts again from Help: closes the open sheet, starts at the first step and asks for focus", () => {
    const { controller, services } = testController({
      services: (() => {
        const seen = createFakeServices();
        seen.settings.set({ tourSeen: VERSION });
        return seen;
      })(),
      tour: TOUR,
    });
    controller.toggleSettings();
    controller.startTour();
    expect(controller.getState()).toMatchObject({
      sheetOpen: false,
      tour: { state: { status: "running", step: 0 }, focusRequest: 1 },
    });
    expect(services.settings.get().tourSeen).toBe(VERSION);
    // No focus goes back to Settings: the tour heading takes it.
    expect(controller.takeFocusReturn()).toBeUndefined();
  });

  it("starts from the first step again from Help while running", () => {
    const { controller } = firstVisit();
    controller.takeTour();
    controller.nextTourStep();
    controller.startTour();
    expect(controller.getState().tour.state).toMatchObject({
      status: "running",
      step: 0,
    });
  });

  it("tells a subscriber of each change and returns the same state until one comes", () => {
    const { controller } = firstVisit();
    const listener = vi.fn();
    controller.subscribe(listener);
    const before = controller.getState();
    expect(controller.getState()).toBe(before);
    controller.takeTour();
    expect(listener).toHaveBeenCalledTimes(1);
    expect(controller.getState()).not.toBe(before);
  });
});

describe("a step is done when the person does what it asks", () => {
  it("turns on a layer: announces the next step, leaves focus and opens Layers from Map options meanwhile", () => {
    const { controller, reader } = firstVisit();
    controller.takeTour();
    controller.toggleMapOptions();
    expect(controller.getState()).toMatchObject({
      sheetOpen: true,
      sheetSection: "layers",
    });
    controller.layersChanged(layersOn("rain"));
    expect(controller.getState().tour).toMatchObject({
      state: { status: "running", step: 1 },
      focusRequest: 1,
    });
    expect(reader.said).toEqual([stepAnnouncement(1)]);
  });

  it("reads the section a step asks for, not the step's id", () => {
    const named: readonly TourStep[] = [
      { ...(STEPS[0] as TourStep), id: "layers", opens: undefined },
    ];
    const { controller } = testController({
      tour: { steps: named, version: VERSION },
    });
    controller.takeTour();
    controller.toggleMapOptions();
    expect(controller.getState().sheetSection).toBe("layers");
  });

  it.each(["shapes", "settings", "help"] as const)(
    "opens Layers, not an empty or wrong sheet, for a step that asks for %s",
    (opens) => {
      const named: readonly TourStep[] = [{ ...(STEPS[0] as TourStep), opens }];
      const { controller } = testController({
        tour: { steps: named, version: VERSION },
      });
      controller.takeTour();
      controller.toggleMapOptions();
      expect(controller.getState()).toMatchObject({
        sheetOpen: true,
        sheetSection: "layers",
        mapOptionsOpen: true,
      });
    },
  );

  it("opens the basemap picker for a step that asks for the basemap", () => {
    const named: readonly TourStep[] = [
      { ...(STEPS[0] as TourStep), opens: "basemap" },
    ];
    const { controller } = testController({
      tour: { steps: named, version: VERSION },
    });
    controller.takeTour();
    controller.toggleMapOptions();
    expect(controller.getState().sheetSection).toBe("basemap");
  });

  it("opens the Layers panel on Layers when no current step asks for a section", () => {
    const { controller } = firstVisit();
    controller.toggleMapOptions();
    expect(controller.getState().sheetSection).toBe("layers");
    controller.toggleMapOptions();
    controller.takeTour();
    controller.nextTourStep();
    controller.toggleMapOptions();
    expect(controller.getState().sheetSection).toBe("layers");
  });

  it("does not move for the layers that were on before the step began, nor for a layer turned off", () => {
    const { controller, reader } = firstVisit();
    controller.layersChanged(layersOn("rain", "wind"));
    controller.takeTour();
    controller.layersChanged(layersOn("rain", "wind"));
    controller.layersChanged(layersOn("rain"));
    expect(controller.getState().tour.state).toMatchObject({ step: 0 });
    expect(reader.said).toEqual([]);
    controller.layersChanged(layersOn("rain", "wind", "snow"));
    expect(controller.getState().tour.state).toMatchObject({ step: 1 });
  });

  it("changes the map shape, which the settings hold", () => {
    const { controller, services, reader } = firstVisit();
    controller.takeTour();
    controller.layersChanged(layersOn("rain"));
    reader.said.length = 0;
    services.settings.set({ projection: "globe" });
    expect(controller.getState().tour.state).toMatchObject({ step: 2 });
    expect(reader.said).toEqual([stepAnnouncement(2)]);
  });

  it("opens search, and the last step says the tour is finished and shows the ending", () => {
    const { controller, services, reader } = firstVisit();
    controller.takeTour();
    controller.layersChanged(layersOn("rain"));
    services.settings.set({ projection: "globe" });
    reader.said.length = 0;
    controller.searchFocused();
    expect(controller.getState().tour.state.status).toBe("ended");
    expect(reader.said).toEqual([message("tools.tour.finished", {})]);
  });

  it("ends the welcome card, and stores the answer, when a layer is turned on unprompted", () => {
    const { controller, services, reader } = firstVisit();
    controller.layersChanged(layersOn());
    expect(controller.getState().tour.state.status).toBe("welcome");
    controller.layersChanged(layersOn("rain"));
    expect(controller.getState().tour.state.status).toBe("off");
    expect(services.settings.get().tourSeen).toBe(VERSION);
    expect(reader.said).toEqual([]);
  });
});
