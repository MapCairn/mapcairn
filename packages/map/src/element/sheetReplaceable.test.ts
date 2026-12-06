// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import {
  createFakeServices,
  SAMPLE_ALERT_LAYER,
  samplePoint,
} from "@mapcairn/core";
import { describe, expect, it, vi } from "vitest";
import { createChromeSession } from "../chrome/MapChrome/chromeSession";
import type { MapController, MapControllerState } from "../controller/types";
import type { DataLayers } from "../layers";
import type { SheetPartServices } from "../panels";
import { createFreeCentreReader } from "../tools/Directions/freeCentreTarget";
import { mountedSheetProps, type SheetInputs } from "./sheetProps";

const { messages } = createFakeServices();
const layer = {
  definition: SAMPLE_ALERT_LAYER,
  enabled: true,
  controls: {},
  status: { kind: "on" },
  features: [],
  sortId: "",
  sorted: [],
};
const first = {
  layer,
  feature: samplePoint("a", { title: "Alert A", level: "Red" }, [10, 20]),
};

/** The props for a sheet open as `open` says, with a feature selected and the panel's tool named. */
function propsFor(open: Partial<MapControllerState>) {
  const layers = {
    layers: [layer],
    selected: first,
    choices: null,
    now: () => 0,
    select: vi.fn(),
    backToChoices: vi.fn(),
    hideDetail: vi.fn(),
  } as unknown as DataLayers;
  const state = {
    surface: { surface: "sheet" },
    pin: null,
    sheetOpen: true,
    sheetDetent: "half",
    sheetGroup: "settings",
    sheetSection: "settings",
    directionsOpen: false,
    chosenBasemapId: "fake-vector",
    ...open,
  } as unknown as MapControllerState;
  const inputs = {
    direction: "ltr",
    id: "s",
    idPrefix: "p",
    title: "Map options",
    controller: { closeSheet: vi.fn() } as unknown as MapController,
    state,
    tools: new Set(["map-options"]),
    hasLayers: true,
    layers,
    draw: { shapes: [] },
    directions: { stops: [], result: null },
    freeCentre: createFreeCentreReader(),
    map: { adapter: null, view: { center: { lat: 0, lng: 0 }, zoom: 3 } },
    sheetServices: { canImport: false, canCopyLink: false },
    online: true,
    messages,
    announce: vi.fn(),
    reducedMotion: false,
    units: "metric",
    text: {},
    imageCredits: "C",
    brand: undefined,
    restoreFocus: vi.fn(),
    reads: {
      directions: {},
      parts: {
        basemap: {},
        pin: {},
        help: { finePointer: true },
        settings: { finePointer: true },
        export: { map: null },
      } as unknown as SheetPartServices,
    },
  } as unknown as SheetInputs;
  const session = createChromeSession();
  return mountedSheetProps(inputs, session, session.getState());
}

describe("what gives way to a card", () => {
  it("leaves a card out of Settings, which is not the panel's own content", () => {
    const shown = propsFor({
      sheetGroup: "settings",
      sheetSection: "settings",
    });
    expect(shown.body?.takeover).toBeUndefined();
    expect(shown.title).toBe("Map options");
  });

  it("leaves a card out of Directions", () => {
    const shown = propsFor({ directionsOpen: true });
    expect(shown.body?.directions).toBeDefined();
    expect(shown.body?.takeover).toBeUndefined();
    expect(shown.title).toBe("Map options");
  });

  it("shows the card over the panel's own content", () => {
    const shown = propsFor({
      sheetGroup: "map-options",
      sheetSection: undefined,
    });
    expect(shown.body?.takeover?.title).toBe("Alert A");
  });
});
