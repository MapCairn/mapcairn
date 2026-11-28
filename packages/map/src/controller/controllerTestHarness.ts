// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import {
  BUILT_IN_BASEMAP_CATALOGUE,
  createFakeServices,
  type FakeServices,
  type LatLng,
  type Message,
  type UrlStateValue,
  type ViewState,
} from "@mapcairn/core";
import { onTestFinished } from "vitest";
import { createMapController } from "./createMapController";
import type { MapController, MapReader } from "./types";

/** The view the page wrote, or the default, in these tests. */
export const PAGE_VIEW: ViewState = {
  center: { lat: 20, lng: 0 },
  zoom: 2,
  bearing: 0,
};

/** Where the live map is centred in these tests. */
export const CENTRE: LatLng = { lat: -33.9, lng: 18.4 };

/** A reader that records what the controller tells it. */
export interface RecordingReader extends MapReader {
  readonly said: Message[];
  readonly points: LatLng[];
  cleared: number;
}

export function recordingReader(): RecordingReader {
  const said: Message[] = [];
  const points: LatLng[] = [];
  const reader: RecordingReader = {
    said,
    points,
    cleared: 0,
    announce: (message) => {
      said.push(message);
    },
    measurement: {
      addPoint: (point) => {
        points.push(point);
      },
      clear: () => {
        points.length = 0;
        reader.cleared += 1;
      },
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
}

/** A controller over fake services, with a recording reader connected. */
export function testController({
  services = createFakeServices(),
  link,
  pageBasemapId,
  centre = () => CENTRE,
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
  });
  // So no test leaves a view waiting to be saved on a timer.
  onTestFinished(() => controller.dispose());
  const reader = recordingReader();
  controller.connect(reader);
  return { controller, services, reader };
}
