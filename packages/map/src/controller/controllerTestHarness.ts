// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import {
  BUILT_IN_BASEMAP_CATALOG,
  createFakeServices,
  type FakeServices,
  type LatLng,
  type MapClickEvent,
  type Message,
  type PixelPoint,
  type UrlStateValue,
  type ViewState,
} from "@mapcairn/core";
import { onTestFinished } from "vitest";
import { createMapController } from "./createMapController";
import type { LookUpOutcome, MapController, MapReader } from "./types";

/** The view the page wrote, or the default, in these tests. */
export const PAGE_VIEW: ViewState = {
  center: { lat: 20, lng: 0 },
  zoom: 2,
  bearing: 0,
};

/** Where the live map is centered in these tests. */
export const CENTER: LatLng = { lat: -33.9, lng: 18.4 };

/** A click on the map at a place, as the engine reports one. */
export function clickAt(latlng: LatLng): MapClickEvent {
  return { position: latlng, point: { x: 1, y: 2 } };
}

/** A reader that records what the controller tells it. */
export interface RecordingReader extends MapReader {
  readonly said: Message[];
  /** The clicks the drawing was given. */
  readonly drawn: Pick<MapClickEvent, "position" | "point">[];
  /** How many times an unfinished shape was dropped. */
  discarded: number;
  /** The pixels the drawing was asked to select a shape at. */
  readonly shapePixels: PixelPoint[];
  /** Whether a finished shape is drawn at a pixel, as the drawing answers. */
  shapeHere: boolean;
  /** The stops directions were given, with whatever else came with them. */
  readonly stops: unknown[][];
  /** The messages said with `keep`, which a later message must not replace. */
  readonly kept: Message[];
  /** The pixels asked about, to say how many features are drawn there. */
  readonly pixels: PixelPoint[];
  /** How many features are drawn at a pixel, and at the center. */
  drawnHere: number;
  /** How many times what is drawn at the center was opened. */
  openedAtCenter: number;
  /** The places the raster layers were asked about. */
  readonly lookedUp: LatLng[];
  /** What the next lookups come to: waits for the test to settle it. */
  answer: Promise<LookUpOutcome | null>;
  /** How many times a lookup was canceled. */
  cancels: number;
  /** Whether a lookup is in flight for a cancel to end. */
  lookingUp: boolean;
  /** The middle of what an open sheet leaves free, as the reader answers. */
  openCenter: LatLng | null;
}

export function recordingReader(): RecordingReader {
  const said: Message[] = [];
  const kept: Message[] = [];
  const pixels: PixelPoint[] = [];
  const lookedUp: LatLng[] = [];
  const drawn: Pick<MapClickEvent, "position" | "point">[] = [];
  const shapePixels: PixelPoint[] = [];
  const stops: unknown[][] = [];
  const reader: RecordingReader = {
    said,
    drawn,
    discarded: 0,
    shapePixels,
    shapeHere: false,
    stops,
    drawing: {
      onMapClick: (event) => {
        drawn.push(event);
      },
      selectAt: (point) => {
        shapePixels.push(point);
        return reader.shapeHere;
      },
      discardDraft: () => {
        reader.discarded += 1;
      },
    },
    directions: {
      addStop: (...given: unknown[]) => {
        stops.push(given);
      },
    },
    kept,
    pixels,
    openCenter: null,
    freeCenter: () => reader.openCenter,
    drawnHere: 0,
    openedAtCenter: 0,
    lookedUp,
    answer: Promise.resolve({ asked: 1, found: 0 }),
    cancels: 0,
    lookingUp: false,
    identification: {
      drawnAt: (point) => {
        pixels.push(point);
        return reader.drawnHere;
      },
      openDrawnAtCenter: () => {
        reader.openedAtCenter += 1;
        return reader.drawnHere;
      },
      lookUp: (place) => {
        lookedUp.push(place);
        return reader.answer;
      },
      cancel: () => {
        reader.cancels += 1;
        return reader.lookingUp;
      },
    },
    announce: (message, options) => {
      said.push(message);
      if (options?.keep === true) {
        kept.push(message);
      }
    },
  };
  return reader;
}

/** What a controller of a test is built over. */
export interface ControllerSetup {
  readonly services?: FakeServices;
  readonly link?: UrlStateValue;
  readonly pageBasemapId?: string;
  readonly center?: () => LatLng | null;
}

/** A controller over fake services, with a recording reader connected. */
export function testController({
  services = createFakeServices(),
  link,
  pageBasemapId,
  center = () => CENTER,
}: ControllerSetup = {}): {
  controller: MapController;
  services: FakeServices;
  reader: RecordingReader;
} {
  if (link !== undefined) {
    services.fakes.url.write(link);
    services.fakes.url.writes.length = 0;
  }
  const controller = createMapController({
    services,
    basemaps: BUILT_IN_BASEMAP_CATALOG,
    pageView: PAGE_VIEW,
    pageBasemapId: pageBasemapId ?? null,
    center,
  });
  // So no test leaves a view waiting to be saved on a timer.
  onTestFinished(() => controller.dispose());
  const reader = recordingReader();
  controller.connect(reader);
  return { controller, services, reader };
}
