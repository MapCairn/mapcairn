// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { createFakeServices, FakeMapAdapter } from "@mapcairn/core";
import { describe, expect, it, vi } from "vitest";
import { createChromeSession } from "../chrome/MapChrome/chromeSession";
import type { MapController, MapControllerState } from "../controller/types";
import { freeCenter } from "../layers/reveal";
import { paletteShortcutOf } from "../palette/paletteShortcut";
import type { SheetPartServices } from "../panels";
import type { SheetParts } from "../panels/SheetContent/sheetParts";
import type { DirectionsPanelInputs } from "../tools";
import { createFreeCenterReader } from "../tools/Directions/freeCenterTarget";
import { mountedSheetProps, type SheetInputs } from "./sheetProps";

const { messages } = createFakeServices();

const CONTROLLER = {
  revealMap: vi.fn(),
  chooseBasemap: vi.fn(),
  clearPin: vi.fn(),
  dropPinAtCenter: vi.fn(),
  setDetent: vi.fn(),
  setSheetModal: vi.fn(),
  closeSheet: vi.fn(),
} as unknown as MapController;

/** What the sheet's parts take from the services: the parts are made, never drawn, so nothing here is read. */
const SHEET_PART_SERVICES = {
  basemap: {},
  pin: {},
  help: { finePointer: true },
  settings: { finePointer: true },
  export: { map: null },
} as unknown as SheetPartServices;

function controllerState(
  more: Partial<MapControllerState> = {},
): MapControllerState {
  return {
    pin: null,
    sheetOpen: true,
    sheetDetent: "half",
    sheetGroup: "map-options",
    sheetSection: undefined,
    directionsOpen: false,
    chosenBasemapId: "fake-vector",
    surface: { surface: "sheet" },
    ...more,
  } as unknown as MapControllerState;
}

function inputs(more: Partial<SheetInputs> = {}): SheetInputs {
  return {
    direction: "ltr",
    id: "sheet-1",
    idPrefix: "sheet-parts-1",
    title: "Map options",
    controller: CONTROLLER,
    state: controllerState(),
    tools: new Set(["layers", "draw"]),
    hasLayers: false,
    layers: {} as never,
    draw: { shapes: [] } as never,
    directions: { stops: [], result: null } as never,
    freeCenter: createFreeCenterReader(),
    map: {
      adapter: null,
      view: { center: { lat: 0, lng: 0 }, zoom: 3 },
    } as never,
    sheetServices: { canImport: false, canCopyLink: false } as never,
    online: true,
    messages,
    announce: vi.fn(),
    reducedMotion: false,
    units: "metric",
    text: {} as never,
    imageCredits: "Credits",
    brand: undefined,
    restoreFocus: vi.fn(),
    shortcut: paletteShortcutOf("other"),
    reads: { directions: {} as never, parts: SHEET_PART_SERVICES },
    ...more,
  };
}

describe("mountedSheetProps", () => {
  it("feeds the sheet the layout and height the chrome measured, and where to publish its edges", () => {
    const session = createChromeSession();
    const state = {
      ...session.getState(),
      layout: "panel",
      height: 700,
    } as const;

    const props = mountedSheetProps(inputs(), session, state);

    expect(props.layout).toBe("panel");
    expect(props.viewportHeight).toBe(700);
    expect(props.publishSheetTop).toBe(session.publishSheetTop);
    expect(props.publishSheetDrag).toBe(session.publishSheetDrag);
    expect(props.publishSheetDetent).toBe(session.publishSheetDetent);
    expect(props.publishPanelEdge).toBe(session.publishPanelEdge);
  });

  it("wires the sheet to the controller, and names it for the end stack's buttons", () => {
    const session = createChromeSession();

    const props = mountedSheetProps(inputs(), session, session.getState());

    expect(props).toMatchObject({
      id: "sheet-1",
      idPrefix: "sheet-parts-1",
      title: "Map options",
      testId: "map-options-sheet",
      open: true,
      detent: "half",
      onDetentChange: CONTROLLER.setDetent,
      onModalChange: CONTROLLER.setSheetModal,
      onClose: CONTROLLER.closeSheet,
    });
  });

  it("hands the sheet nothing to hold while it is closed", () => {
    const session = createChromeSession();

    const props = mountedSheetProps(
      inputs({ state: controllerState({ sheetOpen: false }) }),
      session,
      session.getState(),
    );

    expect(props.body).toBeNull();
  });

  it("holds the Directions panel while directions are open, and the content otherwise", () => {
    const session = createChromeSession();
    const state = session.getState();
    const content = mountedSheetProps(inputs(), session, state).body;
    const directions = mountedSheetProps(
      inputs({ state: controllerState({ directionsOpen: true }) }),
      session,
      state,
    ).body;

    expect(content).toHaveProperty("content");
    expect(directions).toHaveProperty("directions");
  });

  it("holds the Shapes section alone when the Shapes sheet is open, with or without the Layers panel", () => {
    const session = createChromeSession();

    for (const tools of [new Set(["draw"]), new Set(["layers", "draw"])]) {
      const props = mountedSheetProps(
        inputs({
          tools: tools as never,
          state: controllerState({
            sheetGroup: "shapes",
            sheetSection: "shapes",
          }),
        }),
        session,
        session.getState(),
      );

      expect(
        Object.keys(
          (props.body as { content: { parts: object } }).content.parts,
        ),
      ).toEqual(["shapes"]);
    }
  });

  it("leaves the Shapes section out of the Layers panel", () => {
    const session = createChromeSession();

    const props = mountedSheetProps(inputs(), session, session.getState());

    const { parts } = (props.body as { content: { parts: SheetParts } })
      .content;
    expect(parts.shapes).toBeUndefined();
    expect(parts.basemap).toBeDefined();
  });

  it("tells the Layers section where the chrome leaves the map free", () => {
    const session = createChromeSession();
    const state = {
      ...session.getState(),
      layout: "panel",
      width: 1000,
      height: 600,
      panelEdge: 400,
    } as const;

    const props = mountedSheetProps(
      inputs({ hasLayers: true, layers: { layers: [] } as never }),
      session,
      state,
    );

    const layers = (props.body as { content: { parts: SheetParts } }).content
      .parts.layers;
    expect(layers?.geometry).toMatchObject({
      layout: "panel",
      viewport: { width: 1000, height: 600 },
      panelEdge: 400,
      direction: "ltr",
    });
  });

  it.each([
    ["ltr", 700],
    ["rtl", 300],
  ] as const)(
    "gives the Directions panel the middle of what the chrome leaves free, reading %s",
    (direction, x) => {
      const adapter = new FakeMapAdapter();
      vi.spyOn(adapter, "unproject").mockImplementation((pixel) => ({
        lat: pixel.y,
        lng: pixel.x,
      }));
      const session = createChromeSession();
      const state = {
        ...session.getState(),
        layout: "panel",
        width: 1000,
        height: 600,
        panelEdge: 400,
      } as const;

      const props = mountedSheetProps(
        inputs({
          direction,
          state: controllerState({ directionsOpen: true }),
          map: {
            adapter,
            view: { center: { lat: 0, lng: 0 }, zoom: 3 },
          } as never,
        }),
        session,
        state,
      );

      const free = freeCenter({
        layout: "panel",
        viewport: { width: 1000, height: 600 },
        panelEdge: 400,
        direction,
      });
      const { center } = (props.body as { directions: DirectionsPanelInputs })
        .directions;
      expect(free?.x).toBe(x);
      expect(center()).toEqual({ lat: free?.y, lng: free?.x });
    },
  );
});
