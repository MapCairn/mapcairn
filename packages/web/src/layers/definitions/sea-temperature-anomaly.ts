// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import type { TileLayerDefinition } from "@mapcairn/core";
import { hostText } from "../../i18n/hostMessages";

/**
 * How much warmer or cooler the sea surface is than normal, from the JPL MUR
 * analysis served by NASA GIBS as WMTS tiles, one image a day. Unusually warm
 * water along the equator in the eastern and central Pacific is the sign of
 * El Nino, and unusually cool water is La Nina. The newest images arrive a
 * couple of days late, so the newest date is three days ago, and the series
 * starts on 2026-01-11.
 */
const seaTemperatureAnomaly: TileLayerDefinition = {
  id: "sea-temperature-anomaly",
  name: hostText("layer.sea-temperature-anomaly.name"),
  description: hostText("layer.sea-temperature-anomaly.description"),
  group: hostText("layer.group.oceans"),
  attribution: [
    {
      text: "We acknowledge the use of imagery provided by services from NASA's Global Imagery Browse Services (GIBS), part of NASA's Earth Science Data and Information System (ESDIS).",
      href: "https://www.earthdata.nasa.gov/engage/open-data-services-software/earthdata-developer-portal/gibs-api",
    },
    {
      text: "GHRSST Level 4 MUR sea surface temperature analysis, NASA JPL PO.DAAC",
      href: "https://podaac.jpl.nasa.gov/dataset/MUR-JPL-L4-GLOB-v4.1",
    },
  ],
  controls: [
    {
      kind: "date",
      id: "date",
      label: hostText("layer.control.date"),
      min: "2026-01-11",
      max: { daysAgo: 3 },
      default: { daysAgo: 3 },
    },
    {
      kind: "opacity",
      id: "opacity",
      label: hostText("layer.control.opacity"),
      default: 0.8,
    },
  ],
  source: {
    kind: "tiles",
    tiles:
      "https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/GHRSST_L4_MUR_Sea_Surface_Temperature_Anomalies/default/{date}/GoogleMapsCompatible_Level7/{z}/{y}/{x}.png",
    tileSize: 256,
    maxzoom: 7,
  },
};

export default seaTemperatureAnomaly;
