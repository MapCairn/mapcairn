// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import type {
  MessageCatalogue,
  ReadingDirection,
  SheetSection,
  UnitSystem,
} from "@mapcairn/core";
import type { Ref } from "react";
import {
  type ChromeSession,
  type ChromeState,
  chromeGeometryOf,
  type PinCardHandle,
  Sheet,
  type SheetBody,
  sheetFeedOf,
} from "../chrome";
import type { MapController, MapControllerState } from "../controller/types";
import type { MapContextValue } from "../host";
import type { DataLayers } from "../layers";
import { layersPart } from "../layers/layersPart";
import { sheetContentParts, useSheetPartServices } from "../panels";
import { shapesPart } from "../panels/ShapesSection/shapesPart";
import { sheetGeometryOf } from "../panels/SheetContent/sheetGeometry";
import type { SheetParts } from "../panels/SheetContent/sheetParts";
import {
  type DirectionsPanelInputs,
  directionsPart,
  type UseDirections,
  type UseDraw,
  useDirectionsServices,
} from "../tools";
import type { Announce } from "../ui";
import type { HostText } from "./hostText";
import { mountedShortcuts } from "./mountedShortcuts";
import type { SheetServices } from "./sheetServices";
import type { MapTool } from "./tools";

/** What the sheet of one mounted map reads and changes. */
export interface MountedSheetProps {
  /** The session that measures this map's chrome, where the sheet publishes its edges. */
  readonly session: ChromeSession;
  /** The state of that session: where the chrome leaves the map free. */
  readonly chromeState: ChromeState;
  /** The page's reading direction, which says which side the side panel is on. */
  readonly direction: ReadingDirection;
  /** The element id, which the end stack's buttons name in `aria-controls`. */
  readonly id: string;
  /** The title, named for the map when it has a label. */
  readonly title: string;
  readonly controller: MapController;
  readonly state: MapControllerState;
  readonly tools: ReadonlySet<MapTool>;
  /** Whether the page gave layers, for the sheet's layers section. */
  readonly hasLayers: boolean;
  readonly layers: DataLayers;
  readonly draw: UseDraw;
  readonly directions: UseDirections;
  /**
   * The map's engine adapter once it exists, which "Show on map", an import
   * and Save image move or read, and its view, which decides where "at the
   * map centre" is.
   */
  readonly map: Pick<MapContextValue, "adapter" | "view">;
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
  /** Starts the first-visit tour from Help. */
  readonly onStartTour?: () => void;
  /** The element's container for the sheet's brand, which the host fills. */
  readonly brand: HTMLElement | undefined;
  /** Receives what can be asked of the Pin section's card. */
  readonly pinCardRef: Ref<PinCardHandle>;
  /** Puts focus back where it came from once the sheet has closed. */
  readonly restoreFocus: () => void;
}

/**
 * The sheet of one mounted map. It reads what the sheet holds, which is the
 * Directions panel while directions are open, the Shapes section alone for a
 * map whose only sheet content is the drawing, and otherwise the sheet's
 * content, and hands the sheet that body only while it is open, with what the
 * chrome measured, which it is given as the session's state.
 */
export function MountedSheet({
  session,
  chromeState,
  direction,
  id,
  title,
  controller,
  state,
  tools,
  hasLayers,
  layers,
  draw,
  directions,
  map,
  sheetServices,
  online,
  messages,
  announce,
  reducedMotion,
  units,
  text,
  imageCredits,
  onStartTour,
  brand,
  pinCardRef,
  restoreFocus,
}: MountedSheetProps) {
  const { geometry, mapKeyClearance } = sheetGeometryOf(chromeState, direction);
  const layersInputs = layersPart({
    layers: hasLayers ? layers : undefined,
    onShowOnMap: controller.revealMap,
    intro: "",
    map: map.adapter,
    saver: sheetServices.saver,
    reducedMotion,
    online,
    geometry,
    mapKeyClearance,
  });
  // The Shapes section is the draw tool's: without the tool there is none, in
  // the shapes-only body too (which, without Map options, only that tool's
  // button opens).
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
    useDirectionsServices(chromeGeometryOf(chromeState), map, direction),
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
      layersPart: layersInputs,
      shapesPart: shapes,
      imageShapes: tools.has("draw") ? draw.shapes : undefined,
      privacyHref: text.privacyHref,
      privacyNote: text.privacyNote,
      about: text.about,
      onStartTour,
      hasSearch: tools.has("search"),
      shortcuts: mountedShortcuts(tools, hasLayers),
    },
    useSheetPartServices(map.adapter),
  );
  const shapesOnly =
    state.sheetGroup === "map-options" && !tools.has("map-options");
  return (
    <Sheet
      {...sheetFeedOf(session, chromeState)}
      id={id}
      messages={messages}
      announce={announce}
      reducedMotion={reducedMotion}
      testId="map-options-sheet"
      open={state.sheetOpen}
      title={title}
      detent={state.sheetDetent}
      onDetentChange={controller.setDetent}
      onModalChange={controller.setSheetModal}
      onClose={controller.closeSheet}
      brand={brand}
      restoreFocus={restoreFocus}
      pinCardRef={pinCardRef}
      body={chooseBody({
        open: state.sheetOpen,
        directionsOpen: state.directionsOpen,
        shapesOnly,
        directions: directionsInputs,
        parts,
        shapes,
        section: state.sheetSection,
      })}
    />
  );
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
