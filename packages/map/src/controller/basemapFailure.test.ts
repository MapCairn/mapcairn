// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import {
  type BasemapDefinition,
  createFakeServices,
  getBasemap,
  MapEngineError,
} from "@mapcairn/core";
import { describe, expect, it } from "vitest";
import { testController } from "./controllerTestHarness";

function basemap(id: string): BasemapDefinition {
  const found = getBasemap(id);
  if (!found) {
    throw new Error(`No basemap ${id}`);
  }
  return found;
}

const BRIGHT = basemap("bright");
const FIORD = basemap("fiord");
const LIBERTY = basemap("liberty");
const POSITRON = basemap("positron");
const STREETS = basemap("osm");
const NONE_DOWN: ReadonlySet<string> = new Set();

function setup(stored: string | null = "positron", linked?: string) {
  const services = createFakeServices();
  if (stored !== null) {
    services.fakes.settings.set({ basemapId: stored });
  }
  const built = testController({
    services,
    ...(linked === undefined ? {} : { link: { basemapId: linked } }),
  });
  const saved = () => services.fakes.settings.get().basemapId;
  const state = () => built.controller.getState();
  return { ...built, saved, state };
}

function setupFor(theme: "light" | "dark", stored: string | null = null) {
  const services = createFakeServices();
  services.fakes.theme.setSystemTheme(theme);
  if (stored !== null) {
    services.fakes.settings.set({ basemapId: stored });
  }
  const built = testController({ services });
  return {
    ...built,
    saved: () => services.fakes.settings.get().basemapId,
    state: () => built.controller.getState(),
  };
}

describe("a basemap swap that cannot load", () => {
  it("keeps drawing the kept basemap, shows the failed pick as chosen and saves nothing", () => {
    const { controller, saved, state } = setup();
    controller.chooseBasemap("osm");
    controller.basemapFailed(new Error("404"), STREETS, POSITRON);
    expect(state()).toMatchObject({
      basemapId: "positron",
      chosenBasemapId: "osm",
      basemapFailure: {
        id: "osm",
        name: "basemap.osm.name",
        unavailable: false,
        stayed: false,
      },
    });
    expect(saved()).toBe("positron");
  });

  it("goes back to the saved choice, and clears the failure", () => {
    const { controller, saved, state } = setup();
    controller.chooseBasemap("osm");
    controller.basemapFailed(new Error("404"), STREETS, POSITRON);
    controller.goBackBasemap();
    expect(state()).toMatchObject({
      basemapId: "positron",
      chosenBasemapId: "positron",
      basemapFailure: null,
    });
    expect(saved()).toBe("positron");
  });

  it("saves nothing on going back when the swap that failed was not the last one asked for", () => {
    const { controller, saved } = setup("bright");
    controller.chooseBasemap("liberty");
    controller.chooseBasemap("positron");
    controller.basemapFailed(new Error("404"), POSITRON, LIBERTY);
    controller.goBackBasemap();
    expect(saved()).toBe("bright");
  });

  it("takes what the map says it kept as the basemap to draw", () => {
    const { controller, state } = setup("bright");
    controller.chooseBasemap("liberty");
    controller.chooseBasemap("positron");
    controller.basemapFailed(new Error("404"), POSITRON, LIBERTY);
    expect(state().basemapId).toBe("liberty");
  });

  it("saves the basemap on screen when it is picked again, which loads nothing", () => {
    const { controller, saved, state } = setupFor("light");
    controller.chooseBasemap("osm");
    controller.basemapFailed(new Error("404"), STREETS, BRIGHT);
    controller.chooseBasemap("bright");
    expect(saved()).toBe("bright");
    expect(state()).toMatchObject({
      basemapId: "bright",
      chosenBasemapId: "bright",
      basemapFailure: null,
    });
  });

  it("drops the failure when the page asks for another basemap", () => {
    const { controller, state } = setup();
    controller.chooseBasemap("osm");
    controller.basemapFailed(new Error("404"), STREETS, POSITRON);
    controller.setPageBasemap("liberty");
    expect(state()).toMatchObject({
      basemapId: "liberty",
      chosenBasemapId: "liberty",
      basemapFailure: null,
    });
  });

  it("drops the failure when another basemap is chosen", () => {
    const { controller, saved, state } = setup();
    controller.chooseBasemap("osm");
    controller.basemapFailed(new Error("404"), STREETS, POSITRON);
    controller.chooseBasemap("liberty");
    expect(state().basemapFailure).toBeNull();
    expect(state().chosenBasemapId).toBe("liberty");
    expect(saved()).toBe("positron");
  });
});

describe("a map that cannot start on a basemap", () => {
  const loadFailed = new MapEngineError("load-failed");
  const hosted = { ...STREETS, name: "Hosted" };

  it("falls back to the default and names the basemap that failed", () => {
    const { controller, saved, state } = setup("osm");
    controller.engineFailed(loadFailed, STREETS);
    expect(state()).toMatchObject({
      basemapId: "bright",
      basemapFailure: { id: "osm", unavailable: false, stayed: false },
    });
    expect(saved()).toBe("osm");
  });

  it("names the basemap as its definition writes it", () => {
    const { controller, state } = setup("osm");
    controller.engineFailed(loadFailed, hosted);
    expect(state().basemapFailure?.name).toBe("Hosted");
  });

  it("saves the default when the person goes back, so the next start stops asking for the failed one", () => {
    const { controller, saved, state } = setup("osm");
    controller.engineFailed(loadFailed, STREETS);
    controller.goBackBasemap();
    expect(state()).toMatchObject({
      basemapFailure: null,
      chosenBasemapId: "bright",
    });
    expect(saved()).toBe("bright");
  });

  it("does the same for a basemap named by a link, which it then stops using", () => {
    const { controller, state } = setup("positron", "osm");
    expect(state().basemapId).toBe("osm");
    controller.engineFailed(loadFailed, STREETS);
    controller.goBackBasemap();
    expect(state().chosenBasemapId).toBe("bright");
  });

  it("leaves a failure of the default basemap alone", () => {
    const { controller, state } = setup("bright");
    controller.engineFailed(loadFailed, BRIGHT);
    expect(state().basemapFailure).toBeNull();
  });

  it("leaves a map that has no WebGL alone", () => {
    const { controller, state } = setup("osm");
    controller.engineFailed(new MapEngineError("webgl-unavailable"), STREETS);
    expect(state().basemapFailure).toBeNull();
    expect(state().basemapId).toBe("osm");
  });

  it("leaves an engine that stopped alone", () => {
    const { controller, state } = setup("osm");
    controller.engineFailed(new MapEngineError("stopped"), STREETS);
    expect(state().basemapFailure).toBeNull();
    expect(state().basemapId).toBe("osm");
  });

  it("falls back to the theme's default, not Bright", () => {
    const { controller, state } = setupFor("dark", "liberty");
    controller.engineFailed(loadFailed, LIBERTY);
    expect(state().basemapId).toBe("fiord");
  });
});

describe("a basemap whose tiles all fail", () => {
  it("goes back to the one drawn before it, naming the failure", () => {
    const { controller, state } = setup("liberty");
    controller.chooseBasemap("osm");
    controller.basemapApplied(STREETS);
    controller.basemapUnavailable(STREETS, new Set(["osm"]));
    expect(state()).toMatchObject({
      basemapId: "liberty",
      basemapFailure: { id: "osm", unavailable: true, stayed: false },
    });
  });

  it("falls back to the default when nothing was drawn before, such as a saved basemap at start", () => {
    const { controller, state } = setup("osm");
    controller.basemapUnavailable(STREETS, new Set(["osm"]));
    expect(state().basemapId).toBe("bright");
  });

  it("never falls back to a basemap that is itself unavailable", () => {
    const { controller, state } = setup("liberty");
    controller.basemapApplied(LIBERTY);
    controller.chooseBasemap("osm");
    controller.basemapApplied(STREETS);
    controller.basemapUnavailable(STREETS, new Set(["osm", "liberty"]));
    expect(state().basemapId).toBe("bright");
  });

  it("stays on the basemap, and says so, when nothing else is left to draw", () => {
    const { controller, state } = setup("bright");
    controller.basemapUnavailable(BRIGHT, new Set(["bright"]));
    expect(state()).toMatchObject({
      basemapId: "bright",
      basemapFailure: { id: "bright", unavailable: true, stayed: true },
    });
  });

  it("puts back the choice saved before one chosen in this session that proved to be down", () => {
    const { controller, saved, state } = setup("liberty");
    controller.basemapApplied(LIBERTY);
    controller.chooseBasemap("osm");
    controller.basemapApplied(STREETS);
    expect(saved()).toBe("osm");
    controller.basemapUnavailable(STREETS, new Set(["osm"]));
    expect(saved()).toBe("liberty");
    expect(state().chosenBasemapId).toBe("liberty");
    controller.goBackBasemap();
    expect(saved()).toBe("liberty");
    expect(state().basemapFailure).toBeNull();
  });

  it("restores the earlier choice when the report follows the load in one go", () => {
    const { controller, saved } = setup("liberty");
    controller.basemapApplied(LIBERTY);
    controller.chooseBasemap("osm");
    controller.basemapApplied(STREETS);
    controller.basemapUnavailable(STREETS, NONE_DOWN);
    expect(saved()).toBe("liberty");
  });

  it("restores a null choice when nothing had been chosen yet", () => {
    const { controller, saved, state } = setup(null);
    controller.chooseBasemap("osm");
    controller.basemapApplied(STREETS);
    expect(saved()).toBe("osm");
    controller.basemapUnavailable(STREETS, new Set(["osm"]));
    expect(state().chosenBasemapId).toBe("bright");
    expect(saved()).toBeNull();
  });

  it("leaves a long-standing saved choice alone until the person goes back", () => {
    const { controller, saved } = setup("osm");
    controller.basemapUnavailable(STREETS, new Set(["osm"]));
    expect(saved()).toBe("osm");
    controller.goBackBasemap();
    expect(saved()).toBe("bright");
  });

  it("leaves a linked basemap alone, saving nothing", () => {
    const { controller, saved, state } = setup("positron", "osm");
    controller.basemapUnavailable(STREETS, new Set(["osm"]));
    expect(state().basemapId).toBe("bright");
    expect(saved()).toBe("positron");
  });

  it("restores only for the basemap that was chosen, not an earlier one reported late", () => {
    const { controller, saved, state } = setup("liberty");
    controller.basemapApplied(LIBERTY);
    controller.chooseBasemap("osm");
    controller.basemapApplied(STREETS);
    controller.chooseBasemap("positron");
    controller.basemapApplied(POSITRON);
    controller.basemapUnavailable(STREETS, new Set(["osm"]));
    expect(saved()).toBe("positron");
    expect(state().basemapFailure).toBeNull();
  });

  it("only marks a basemap that is no longer the one drawn, and does not switch the map", () => {
    const { controller, state } = setup("liberty");
    controller.basemapApplied(LIBERTY);
    controller.basemapUnavailable(STREETS, new Set(["osm"]));
    expect(state()).toMatchObject({
      basemapId: "liberty",
      basemapFailure: null,
    });
  });

  it("goes back to a basemap that drew again, not the default", () => {
    const { controller, state } = setup("bright");
    controller.chooseBasemap("liberty");
    controller.basemapApplied(LIBERTY);
    controller.chooseBasemap("osm");
    controller.basemapApplied(STREETS);
    controller.basemapUnavailable(STREETS, new Set(["osm"]));
    expect(state().basemapId).toBe("liberty");
  });

  it("does not turn a follower into a chooser when the default's own provider is down and the person goes back", () => {
    const { controller, saved, services } = setupFor("dark");
    controller.basemapUnavailable(FIORD, new Set(["fiord"]));
    controller.goBackBasemap();
    expect(saved()).toBeNull();
    services.fakes.theme.setSystemTheme("light");
    expect(controller.getState().basemapId).toBe("bright");
  });

  it("puts a follower back to following when the basemap it chose proves to be down", () => {
    const { controller, saved } = setupFor("dark");
    controller.chooseBasemap("osm");
    controller.basemapApplied(STREETS);
    controller.basemapUnavailable(STREETS, new Set(["osm"]));
    expect(saved()).toBeNull();
  });

  it("keeps the choice saved before when the shown, saved basemap is pressed again", () => {
    const { controller, saved } = setupFor("light", "positron");
    controller.chooseBasemap("osm");
    controller.basemapApplied(STREETS);
    controller.chooseBasemap("osm");
    controller.basemapUnavailable(STREETS, new Set(["osm"]));
    expect(saved()).toBe("positron");
  });

  it("falls back to the theme's default", () => {
    const { controller, state } = setupFor("dark", "liberty");
    controller.basemapUnavailable(LIBERTY, new Set(["liberty"]));
    expect(state().basemapId).toBe("fiord");
  });

  it("saves the earlier basemap the map went back to when a follower's default is down and the person goes back", () => {
    const { controller, saved, state, services } = setupFor("light");
    services.fakes.theme.setSystemTheme("dark");
    controller.basemapApplied(FIORD);
    controller.basemapUnavailable(FIORD, new Set(["fiord"]));
    expect(state().basemapId).toBe("bright");
    controller.goBackBasemap();
    expect(saved()).toBe("bright");
    expect(state()).toMatchObject({
      basemapFailure: null,
      basemapId: "bright",
    });
  });
});
