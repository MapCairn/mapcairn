// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import {
  BUILT_IN_BASEMAP_CATALOGUE,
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
import type {
  LookUpOutcome,
  MapController,
  MapReader,
  TourOptions,
} from "./types";

/** The view the page wrote, or the default, in these tests. */
export const PAGE_VIEW: ViewState = {
  center: { lat: 20, lng: 0 },
  zoom: 2,
  bearing: 0,
};

/** Where the live map is centred in these tests. */
export const CENTRE: LatLng = { lat: -33.9, lng: 18.4 };

/** A click on the map at a place, as the engine reports one. */
export function clickAt(latlng: LatLng): MapClickEvent {
  return { latlng, point: { x: 1, y: 2 } };
}

/** A reader that records what the controller tells it. */
export interface RecordingReader extends MapReader {
  readonly said: Message[];
  /** The clicks the drawing was given. */
  readonly drawn: Pick<MapClickEvent, "latlng" | "point">[];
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
  /** How many features are drawn at a pixel, and at the centre. */
  drawnHere: number;
  /** How many times what is drawn at the centre was opened. */
  openedAtCentre: number;
  /** The places the raster layers were asked about. */
  readonly lookedUp: LatLng[];
  /** What the next lookups come to: waits for the test to settle it. */
  answer: Promise<LookUpOutcome | null>;
  /** How many times a lookup was cancelled. */
  cancels: number;
  /** Whether a lookup is in flight for a cancel to end. */
  lookingUp: boolean;
  /** The middle of what an open sheet leaves free, as the reader answers. */
  openCentre: LatLng | null;
}

export function recordingReader(): RecordingReader {
  const said: Message[] = [];
  const kept: Message[] = [];
  const pixels: PixelPoint[] = [];
  const lookedUp: LatLng[] = [];
  const drawn: Pick<MapClickEvent, "latlng" | "point">[] = [];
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
    openCentre: null,
    freeCentre: () => reader.openCentre,
    drawnHere: 0,
    openedAtCentre: 0,
    lookedUp,
    answer: Promise.resolve({ asked: 1, found: 0 }),
    cancels: 0,
    lookingUp: false,
    identification: {
      drawnAt: (point) => {
        pixels.push(point);
        return reader.drawnHere;
      },
      openDrawnAtCentre: () => {
        reader.openedAtCentre += 1;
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
  readonly centre?: () => LatLng | null;
  readonly tour?: TourOptions;
}

/** A controller over fake services, with a recording reader connected. */
export function testController({
  services = createFakeServices(),
  link,
  pageBasemapId,
  centre = () => CENTRE,
  tour,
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
    basemaps: BUILT_IN_BASEMAP_CATALOGUE,
    pageView: PAGE_VIEW,
    pageBasemapId: pageBasemapId ?? null,
    centre,
    tour,
  });
  // So no test leaves a view waiting to be saved on a timer.
  onTestFinished(() => controller.dispose());
  const reader = recordingReader();
  controller.connect(reader);
  return { controller, services, reader };
}
