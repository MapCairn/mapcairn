// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import type {
  MessageCatalogue,
  ReadingDirection,
  SheetSection,
  UnitSystem,
} from "@mapcairn/core";
import {
  type ChromeSession,
  type ChromeState,
  chromeGeometryOf,
  type SheetBody,
  type SheetProps,
  sheetFeedOf,
} from "../chrome";
import type { SheetTakeover } from "../chrome/Sheet/sheetBody";
import type { MapController, MapControllerState } from "../controller/types";
import type { MapContextValue } from "../host";
import type { DataLayers } from "../layers";
import type { FeatureSelectionState } from "../layers/featureSelectionState";
import { type FoundTakeover, foundTakeover } from "../layers/foundTakeover";
import { layersPart } from "../layers/layersPart";
import type { PaletteShortcut } from "../palette/paletteShortcut";
import { type SheetPartServices, sheetContentParts } from "../panels";
import { shapesPart } from "../panels/ShapesSection/shapesPart";
import type { SheetParts } from "../panels/SheetContent/sheetParts";
import {
  type DirectionsPanelInputs,
  type DirectionsServiceReads,
  type DirectionsView,
  type DrawView,
  directionsPart,
  directionsServicesOf,
} from "../tools";
import type { FreeCentreReader } from "../tools/Directions/freeCentreTarget";
import type { Announce } from "../ui";
import type { HostText } from "./hostText";
import { mountedShortcuts } from "./mountedShortcuts";
import type { SheetServices } from "./sheetServices";
import type { MapTool } from "./tools";

/** What the sheet of one mounted map reads and changes, besides what the chrome measured. */
export interface SheetInputs {
  /** The page's reading direction, which says which side the side panel is on. */
  readonly direction: ReadingDirection;
  /** The element id, which the end stack's buttons name in `aria-controls`. */
  readonly id: string;
  /** What the ids inside the sheet are made from, unique on the page. */
  readonly idPrefix: string;
  /** The title, named for the map when it has a label. */
  readonly title: string;
  readonly controller: MapController;
  readonly state: MapControllerState;
  readonly tools: ReadonlySet<MapTool>;
  /** Whether the page gave layers, for the sheet's layers section. */
  readonly hasLayers: boolean;
  readonly layers: DataLayers;
  /** The selected set, or null or left out when the page gave no store. */
  readonly selection?: FeatureSelectionState | null;
  readonly draw: DrawView;
  readonly directions: DirectionsView;
  /**
   * The map's engine adapter once it exists, which "Show on map", an import
   * and Save image move or read, and its view, which decides where "at the
   * map centre" is.
   */
  readonly map: Pick<MapContextValue, "adapter" | "view">;
  /** Reads the middle of what the chrome leaves free, one for each map so its answer stays the same while nothing moves. */
  readonly freeCentre: FreeCentreReader;
  /** What the Layers and Shapes sections reach the page with. */
  readonly sheetServices: SheetServices;
  /** Whether the device says it is online, which words a failed layer load. */
  readonly online: boolean | undefined;
  /** The catalogue the sheet words itself and its announcements from. */
  readonly messages: MessageCatalogue;
  /** Speaks the sheet's announcements. */
  readonly announce: Announce;
  /** Whether the person prefers reduced motion. */
  readonly reducedMotion: boolean;
  /** The units the Shapes section shows lengths and areas in. */
  readonly units: UnitSystem;
  /** The words and links the page gave, resolved. */
  readonly text: HostText;
  /** The credits drawn into a saved map image. */
  readonly imageCredits: string;
  /** The element's container for the sheet's brand, which the host fills. */
  readonly brand: HTMLElement | undefined;
  /** Puts focus back where it came from once the sheet has closed. */
  readonly restoreFocus: () => void;
  /** The palette's shortcut, which Help lists when the map names the commands tool. */
  readonly shortcut: PaletteShortcut;
  /** What the Directions panel and the sheet's parts take from the services, which the owner reads. */
  readonly reads: {
    readonly directions: DirectionsServiceReads;
    readonly parts: SheetPartServices;
  };
}

/**
 * What the sheet of one mounted map is given, for the chrome the session
 * measured (`state`). It reads what the sheet holds, which is the Directions
 * panel while directions are open, the Shapes section alone while the draw
 * tool's Shapes sheet is open, and otherwise the sheet's content, and hands
 * the sheet that body only while it is open. It is a plain function: the
 * owner reads the services and the sessions and gives the values.
 */
export function mountedSheetProps(
  {
    direction,
    id,
    idPrefix,
    title,
    controller,
    state,
    tools,
    hasLayers,
    layers,
    selection,
    draw,
    directions,
    map,
    freeCentre,
    sheetServices,
    online,
    messages,
    announce,
    reducedMotion,
    units,
    text,
    imageCredits,
    brand,
    restoreFocus,
    shortcut,
    reads,
  }: SheetInputs,
  session: ChromeSession,
  chromeState: ChromeState,
): SheetProps {
  // Where the chrome covers the map, and on which side the side panel is.
  const geometry = { ...chromeGeometryOf(chromeState), direction };
  const layersInputs = layersPart({
    layers: hasLayers ? layers : undefined,
    selection,
    onShowOnMap: controller.revealMap,
    intro: "",
    map: map.adapter,
    saver: sheetServices.saver,
    online,
    geometry,
  });
  // The Shapes section is the draw tool's own sheet: without the tool there is
  // none.
  const shapes = shapesPart({
    draw: tools.has("draw") ? draw : undefined,
    units,
    canImport: sheetServices.canImport,
    canCopyLink: sheetServices.canCopyLink,
    map: map.adapter,
    geometry,
  });
  const directionsInputs = directionsPart(
    {
      directions,
      pin: state.pin,
      note: text.routingNote,
    },
    directionsServicesOf(
      reads.directions,
      freeCentre.read(chromeGeometryOf(chromeState), map, direction),
      direction,
    ),
  );
  const parts = sheetContentParts(
    {
      section: state.sheetSection,
      basemapId: state.chosenBasemapId,
      onBasemapChange: controller.chooseBasemap,
      imageCredits,
      pin: state.pin
        ? {
            position: state.pin,
            onClear: controller.clearPin,
            lookupNote: text.pinLookupNote,
          }
        : undefined,
      onDropPin: controller.dropPinAtCentre,
      onShowPin: controller.showPin,
      layersPart: layersInputs,
      imageShapes: tools.has("draw") ? draw.shapes : undefined,
      privacyHref: text.privacyHref,
      privacyNote: text.privacyNote,
      about: text.about,
      hasSearch: tools.has("search"),
      shortcuts: mountedShortcuts(tools, hasLayers, shortcut),
    },
    reads.parts,
  );
  const hasPanel = tools.has("layers");
  const body = chooseBody({
    open: state.sheetOpen,
    directionsOpen: state.directionsOpen,
    shapesOnly: state.sheetGroup === "shapes",
    directions: directionsInputs,
    parts,
    shapes,
    section: state.sheetSection,
  });
  // Only the panel's own content gives way to a card: not Settings or Directions.
  const replaceable =
    body?.content !== undefined && state.sheetGroup === "map-options";
  const found = replaceable
    ? foundTakeover(layersInputs, messages, hasPanel)
    : null;
  const pinCard = replaceable
    ? pinTakeover(state, parts.pin, messages, hasPanel, controller.leavePin)
    : null;
  // A dropped pin that holds the sheet wins over a card left open under it.
  const takeover = pinCard ?? found;
  return {
    ...sheetFeedOf(session, chromeState),
    id,
    idPrefix,
    messages,
    announce,
    reducedMotion,
    testId: "map-options-sheet",
    open: state.sheetOpen,
    title: takeover?.title ?? title,
    detent: state.sheetDetent,
    onDetentChange: controller.setDetent,
    onModalChange: controller.setSheetModal,
    onClose:
      takeover !== null && takeover === found
        ? closingFound(controller.closeSheet, found)
        : controller.closeSheet,
    brand,
    restoreFocus,
    body: takeover === null ? body : { ...body, takeover },
  };
}

/** The pin's card, while a dropped pin holds the sheet, else null. */
function pinTakeover(
  { surface }: MapControllerState,
  pin: SheetParts["pin"],
  messages: MessageCatalogue,
  hasPanel: boolean,
  leavePin: () => void,
): SheetTakeover | null {
  if (surface.surface !== "pin" || pin?.pin === undefined) {
    return null;
  }
  return {
    key: "pin",
    title: messages.t("tools.pin.heading", {}),
    back: hasPanel
      ? { label: messages.t("chrome.sheet.back", {}), press: leavePin }
      : undefined,
    pin,
  };
}

/** The sheet's close while a card or a list is shown: closing also lets it go, so the panel opens on its content next time. */
function closingFound(close: () => void, found: FoundTakeover): () => void {
  return () => {
    close();
    found.dismiss();
  };
}

/** What {@link chooseBody} chooses between. */
interface BodyChoice {
  readonly open: boolean;
  readonly directionsOpen: boolean;
  readonly shapesOnly: boolean;
  readonly directions: DirectionsPanelInputs;
  readonly parts: SheetParts;
  readonly shapes: SheetParts["shapes"];
  readonly section: SheetSection | undefined;
}

/** What the sheet is given while it is open, from which of the three it shows. */
function chooseBody({
  open,
  directionsOpen,
  shapesOnly,
  directions,
  parts,
  shapes,
  section,
}: BodyChoice): SheetBody | null {
  if (!open) {
    return null;
  }
  if (directionsOpen) {
    return { directions };
  }
  if (shapesOnly) {
    return { content: { parts: { shapes } } };
  }
  return { content: { parts, section } };
}
