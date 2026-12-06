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
const second = {
  layer,
  feature: samplePoint("b", { title: "Alert B", level: "Red" }, [11, 21]),
};

function layersState(more: Record<string, unknown>) {
  return {
    layers: [layer],
    selected: null,
    choices: null,
    now: () => 0,
    select: vi.fn(),
    backToChoices: vi.fn(),
    hideDetail: vi.fn(),
    ...more,
  } as unknown as DataLayers & Record<string, ReturnType<typeof vi.fn>>;
}

function controller() {
  return {
    closeSheet: vi.fn(),
    leavePin: vi.fn(),
    showPin: vi.fn(),
  } as unknown as MapController & Record<string, ReturnType<typeof vi.fn>>;
}

function sheetState(surface: "sheet" | "pin", pin: boolean) {
  return {
    surface: { surface },
    pin: pin ? { lat: 1, lng: 2 } : null,
    sheetOpen: true,
    sheetDetent: "half",
    sheetGroup: "map-options",
    sheetSection: surface === "pin" ? "pin" : "basemap",
    directionsOpen: false,
    chosenBasemapId: "fake-vector",
  } as unknown as MapControllerState;
}

function props(more: Partial<SheetInputs>) {
  const inputs = {
    direction: "ltr",
    id: "sheet-1",
    idPrefix: "sheet-parts-1",
    title: "Map options",
    controller: controller(),
    state: sheetState("sheet", false),
    tools: new Set(["map-options"]),
    hasLayers: true,
    layers: layersState({}),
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
    imageCredits: "Credits",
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
    ...more,
  } as unknown as SheetInputs;
  const session = createChromeSession();
  return mountedSheetProps(inputs, session, session.getState());
}

describe("what replaces the panel's content", () => {
  it("shows a selected feature under its own title, with Back to the panel", () => {
    const layers = layersState({ selected: first });

    const shown = props({ layers });

    expect(shown.title).toBe("Alert A");
    expect(shown.body?.takeover?.found?.layers).toBe(layers);
    expect(shown.body?.takeover?.back?.label).toBe("Back");

    shown.body?.takeover?.back?.press();
    expect(layers.select).toHaveBeenCalledWith(SAMPLE_ALERT_LAYER.id, null);
    expect(layers.hideDetail).toHaveBeenCalled();
  });

  it("goes from a card back to the list it came from", () => {
    const layers = layersState({ selected: first, choices: [first, second] });

    const back = props({ layers }).body?.takeover?.back;
    back?.press();

    expect(back?.label).toBe("Back to list");
    expect(layers.backToChoices).toHaveBeenCalledWith({ focus: true });
    expect(layers.select).not.toHaveBeenCalled();
  });

  it("shows a list under the number found, with Back to the panel", () => {
    const layers = layersState({ choices: [first, second] });

    const shown = props({ layers });
    shown.body?.takeover?.back?.press();

    expect(shown.title).toBe("2 features here");
    expect(layers.select).toHaveBeenCalledWith(SAMPLE_ALERT_LAYER.id, null);
  });

  it("gives each thing shown its own key, so focus follows a change", () => {
    const keys = [
      { selected: first },
      { selected: second },
      { choices: [first, second] },
    ].map((more) => props({ layers: layersState(more) }).body?.takeover?.key);

    expect(new Set(keys).size).toBe(3);
  });

  it("offers no Back to a panel the map does not have", () => {
    const shown = props({
      tools: new Set(["draw"]),
      layers: layersState({ selected: first }),
    });

    expect(shown.title).toBe("Alert A");
    expect(shown.body?.takeover?.back).toBeUndefined();
  });

  it("closes the sheet and lets the feature go with the one close button", () => {
    const layers = layersState({ selected: first });
    const control = controller();

    props({ layers, controller: control }).onClose();

    expect(control.closeSheet).toHaveBeenCalled();
    expect(layers.select).toHaveBeenCalledWith(SAMPLE_ALERT_LAYER.id, null);
  });

  it("shows the pin card under its own title, with Back to the panel", () => {
    const control = controller();

    const shown = props({
      state: sheetState("pin", true),
      controller: control,
      layers: layersState({ selected: first }),
    });
    shown.body?.takeover?.back?.press();

    expect(shown.title).toBe("Dropped pin");
    expect(shown.body?.takeover?.pin?.pin?.position).toEqual({
      lat: 1,
      lng: 2,
    });
    expect(control.leavePin).toHaveBeenCalled();
  });

  it("keeps the panel's own title and content with a pin it is not showing", () => {
    const shown = props({ state: sheetState("sheet", true) });

    expect(shown.title).toBe("Map options");
    expect(shown.body?.takeover).toBeUndefined();
  });
});
