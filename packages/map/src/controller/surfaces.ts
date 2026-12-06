// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import {
  closeSurface,
  initialSurfaceState,
  isSettingsSection,
  openSheet,
  pressEscape,
  type SheetDetent,
  type SheetSection,
  type SurfaceAction,
  type SurfaceState,
  setDetent,
  startDirections,
  stopDirections,
  surfaceReducer,
} from "@mapcairn/core";
import { createFocusReturn } from "./focusReturn";

/**
 * What the sheet holds, or last held: the Layers panel (`"map-options"`),
 * Settings and Help, the draw tool's Shapes, or the directions panel.
 */
export type SheetGroup = "map-options" | "settings" | "shapes" | "directions";

/** What the open surface means for the interface. */
export interface SurfacesView {
  /** The surface state of `core`'s reducer. */
  readonly surface: SurfaceState;
  /** The sheet is shown: over its own sections, for a pin or for directions. */
  readonly sheetOpen: boolean;
  /** The section the sheet shows. `"pin"` while a dropped pin opened it. */
  readonly sheetSection: SheetSection;
  /** What the sheet holds. It stays while the sheet closes, for its title. */
  readonly sheetGroup: SheetGroup;
  readonly sheetDetent: SheetDetent;
  /** The open sheet is modal, so the rest of the chrome is inert. */
  readonly sheetModal: boolean;
  /** The Map options sheet is the open surface. False for a pin and for Settings. */
  readonly mapOptionsOpen: boolean;
  /** The Settings sheet is the open surface. */
  readonly settingsOpen: boolean;
  /** Measuring is the open surface, so a click on the map adds a point. */
  readonly measuring: boolean;
  /** Drawing is the open surface, so a click on the map draws or selects. */
  readonly drawing: boolean;
  /** Directions is the open surface, so a click on the map adds a stop. */
  readonly directionsOpen: boolean;
}

/**
 * The one open surface over a map, from `core`'s `surfaceReducer`, with the
 * sheet's detent and modality and where focus returns.
 */
export function createSurfaces() {
  const focus = createFocusReturn();
  let surface = initialSurfaceState;
  /** The detent of the sheet while a pin or directions, not a sheet surface, holds it open. */
  let panelDetent: SheetDetent = "half";
  let modal = false;
  let group: SheetGroup = "map-options";

  /** What the sheet holds under the surface now open, or undefined when it is not shown. */
  const shownGroup = (): SheetGroup | undefined => {
    if (surface.surface === "directions") {
      return "directions";
    }
    if (surface.surface !== "sheet" && surface.surface !== "pin") {
      return undefined;
    }
    if (surface.sheetSection === "shapes") {
      return "shapes";
    }
    return isSettingsSection(surface.sheetSection) ? "settings" : "map-options";
  };
  const dispatch = (action: SurfaceAction): void => {
    surface = surfaceReducer(surface, action);
    group = shownGroup() ?? group;
  };
  const closeExplicitly = (action: SurfaceAction = closeSurface()): void => {
    focus.expect(surface);
    dispatch(action);
  };
  const toggleSheet = (wanted: SheetGroup, section: SheetSection): void => {
    if (surface.surface === "sheet" && group === wanted) {
      closeExplicitly();
    } else {
      dispatch(openSheet(section));
    }
  };

  return {
    dispatch,
    closeExplicitly,
    current: (): SurfaceState => surface,
    /** Opens Map options on `section`, or closes it when it is open. */
    toggleMapOptions: (section: SheetSection) =>
      toggleSheet("map-options", section),
    toggleSettings: () => toggleSheet("settings", "settings"),
    toggleDirections: () => {
      if (surface.surface === "directions") {
        closeExplicitly(stopDirections());
      } else {
        panelDetent = "half";
        dispatch(startDirections());
      }
    },
    escape: () => closeExplicitly(pressEscape()),
    /** Goes from the pin card to the panel's Pin section, keeping the detent. */
    leavePin: () => {
      dispatch(openSheet("pin"));
      dispatch(setDetent(panelDetent));
    },
    openPanelAtHalf: () => {
      panelDetent = "half";
    },
    setDetent: (detent: SheetDetent) => {
      if (surface.surface === "sheet") {
        dispatch(setDetent(detent));
      } else {
        panelDetent = detent;
      }
    },
    setModal: (value: boolean) => {
      modal = value;
    },
    takeFocusReturn: () => focus.take(surface),
    view: (): SurfacesView => {
      const kind = surface.surface;
      const sheetOpen = shownGroup() !== undefined;
      const ownSheet = kind === "sheet";
      return {
        surface,
        sheetOpen,
        sheetSection:
          kind === "pin" ? "pin" : (surface.sheetSection ?? "basemap"),
        sheetGroup: group,
        sheetDetent: ownSheet ? surface.sheetDetent : panelDetent,
        // The sheet reports `false` after it has closed, too late for the
        // focus return of that same change, so it is worked out here.
        sheetModal: modal && sheetOpen,
        mapOptionsOpen: ownSheet && group === "map-options",
        settingsOpen: ownSheet && group === "settings",
        measuring: kind === "measure",
        drawing: kind === "draw",
        directionsOpen: kind === "directions",
      };
    },
  };
}

/** The surfaces of one map. */
export type Surfaces = ReturnType<typeof createSurfaces>;
