// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import {
  type BasemapDefinition,
  LiveRegionProvider,
  type MapEngineError,
  MapView,
  SegmentedControl,
  type Services,
  ServicesProvider,
  TooltipProvider,
} from "@mapcairn/sdk";
import { useState } from "react";

/** The zoom range of the one basemap, which the engine's own limits are. */
const MIN_ZOOM = 0;
const MAX_ZOOM = 22;

/** A world view, so the map has something to draw at any size. */
const WORLD_ZOOM = 2;

/** The one basemap, whose style the check answers itself. */
const BASEMAP: BasemapDefinition = {
  id: "hydration-check",
  name: "Hydration check",
  source: { kind: "vector", styleUrl: import.meta.env.VITE_STYLE_URL },
  minZoom: MIN_ZOOM,
  maxZoom: MAX_ZOOM,
  attribution: [],
  appearance: "light",
};

const VIEW = { center: { lat: 0, lng: 0 }, zoom: WORLD_ZOOM, bearing: 0 };

const UNITS = [
  { value: "metric", label: "Metric" },
  { value: "imperial", label: "Imperial" },
];

/** What the page gives the app besides the services. */
export interface AppProps {
  readonly services: Services;
  readonly onEngineError: (error: MapEngineError) => void;
}

/**
 * A map with a segmented control in its chrome, and a button outside it.
 * The server renders it with the SDK's fakes and the browser hydrates it with
 * the real adapter: the markup must be the same.
 */
export function App({ services, onEngineError }: AppProps) {
  const [units, setUnits] = useState("metric");
  return (
    <ServicesProvider services={services}>
      <LiveRegionProvider>
        <TooltipProvider>
          <button type="button" data-testid="outside">
            Outside the map
          </button>
          <div className="map-slot">
            <MapView
              id="hydration-check-map"
              initialView={VIEW}
              basemap={BASEMAP}
              onEngineError={onEngineError}
              chrome={(map) => (
                <>
                  {map}
                  <SegmentedControl
                    label="Units"
                    options={UNITS}
                    value={units}
                    onValueChange={setUnits}
                  />
                </>
              )}
            />
          </div>
        </TooltipProvider>
      </LiveRegionProvider>
    </ServicesProvider>
  );
}
