// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import {
  FakeMapAdapter,
  type MapEngineErrorReason,
  type Services,
} from "@mapcairn/core";
import { byTestId, pressButton, pressTestId, untilShown } from "../drive";
import type { Scenario, Steps } from "../scenario";

/** The tools the notices are shown with: the layers sheet, which holds the basemaps. */
const NOTICE_TOOLS = "layers";

/**
 * The page's words for a map that cannot run: a message key is said in the
 * language of the toolbar, and plain text is shown as written. The notice is the page's: the map has
 * no words of its own for it.
 */
const ENGINE_NOTICE = {
  failed: "app.banner.engineFailed",
  stopped: "The map stopped working. Reload the page to try again.",
  action: "Reload",
} as const;

/** What the SDK reports to the console when an engine cannot start or stops. */
const ENGINE_REPORTS = [/engine (could not start|stopped working)/];

/** The engine, as the services built it. */
function engine({ services }: Steps): FakeMapAdapter {
  return services.fakes.maps[0] as FakeMapAdapter;
}

/** Services whose engine cannot start, for the reason given. */
function engineFailingToStart(reason: MapEngineErrorReason): Partial<Services> {
  return { createMapAdapter: () => new FakeMapAdapter({ failMount: reason }) };
}

/** A map whose engine cannot start. It never draws, so there is nothing to wait for. */
function cannotStart(reason: MapEngineErrorReason, testId: string): Scenario {
  return {
    tools: NOTICE_TOOLS,
    overrides: engineFailingToStart(reason),
    configure: (element) => {
      element.engineNotice = ENGINE_NOTICE;
    },
    drawsMap: false,
    expectedConsoleErrors: ENGINE_REPORTS,
    play: async ({ element }) => {
      await byTestId(element, testId);
    },
  };
}

/** Opens the layers sheet and waits for the basemaps. */
async function openBasemaps(steps: Steps): Promise<void> {
  await pressButton(steps.element, "chrome.bar.layers");
  await untilShown(steps.element, "sheet-section-basemap");
}

/** The states of an engine that cannot start or stops, one for each reason the engine gives. */
export const ENGINE_FAILURES: Readonly<
  Record<MapEngineErrorReason, Scenario | undefined>
> = {
  "webgl-unavailable": cannotStart("webgl-unavailable", "webgl-unavailable"),
  "load-failed": cannotStart("load-failed", "engine-error"),
  stopped: {
    tools: NOTICE_TOOLS,
    configure: (element) => {
      element.engineNotice = ENGINE_NOTICE;
    },
    expectedConsoleErrors: ENGINE_REPORTS,
    play: async (steps) => {
      engine(steps).simulateFatalError();
      await byTestId(steps.element, "engine-error");
    },
  },
  // Saving the map as an image is a panel state: see "Export failed" in
  // Panels/Basemaps, export and shapes.
  "export-failed": undefined,
  // The interface's own chunk failing to load needs the module loader to fail,
  // which the fakes do not drive.
  "interface-load-failed": undefined,
};

/** The banners and the notices of a map that is not working as it should. */
export const NOTICE_SCENARIOS = {
  WebGlMissing: ENGINE_FAILURES["webgl-unavailable"] as Scenario,
  EngineLoadFailed: ENGINE_FAILURES["load-failed"] as Scenario,
  EngineStopped: ENGINE_FAILURES.stopped as Scenario,
  TileError: {
    tools: NOTICE_TOOLS,
    play: async (steps) => {
      engine(steps).simulateTileError();
      await byTestId(steps.element, "tile-error");
    },
  },
  BasemapFailed: {
    tools: NOTICE_TOOLS,
    play: async (steps) => {
      await openBasemaps(steps);
      engine(steps).failNextBasemap();
      await pressTestId(steps.element, "basemap-option-liberty");
      await byTestId(steps.element, "basemap-error");
    },
  },
  BasemapUnavailable: {
    tools: NOTICE_TOOLS,
    play: async (steps) => {
      await openBasemaps(steps);
      engine(steps).simulateBasemapUnavailable();
      await byTestId(steps.element, "basemap-error");
    },
  },
  Offline: {
    tools: NOTICE_TOOLS,
    script: ({ fakes }) => fakes.preferences.set({ online: false }),
    play: async ({ element }) => {
      await byTestId(element, "connection-notice");
    },
  },
  BackOnline: {
    tools: NOTICE_TOOLS,
    script: ({ fakes }) => fakes.preferences.set({ online: false }),
    play: async ({ element, services }) => {
      await byTestId(element, "connection-notice");
      services.fakes.preferences.set({ online: true });
    },
  },
} as const satisfies Record<string, Scenario>;
