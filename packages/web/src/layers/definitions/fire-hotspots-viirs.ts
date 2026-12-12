// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import type { TileLayerDefinition } from "@mapcairn/core";
import { hostText } from "../../i18n/hostMessages";

/**
 * NASA GIBS thermal anomalies from VIIRS on NOAA-21 at 375 m, through the
 * GIBS WMS endpoint. Sharper than MODIS and about five times heavier. Data
 * from 2025-09-04.
 */
const fireHotspotsViirs: TileLayerDefinition = {
  id: "fire-hotspots-viirs",
  name: hostText("layer.fire-hotspots-viirs.name"),
  description: hostText("layer.fire-hotspots-viirs.description"),
  group: hostText("layer.group.fires"),
  attribution: [
    {
      text: "We acknowledge the use of imagery provided by services from NASA's Global Imagery Browse Services (GIBS), part of NASA's Earth Science Data and Information System (ESDIS).",
      href: "https://www.earthdata.nasa.gov/engage/open-data-services-software/earthdata-developer-portal/gibs-api",
    },
  ],
  controls: [
    {
      kind: "date",
      id: "date",
      label: hostText("layer.control.date"),
      min: "2025-09-04",
      max: { daysAgo: 1 },
      default: { daysAgo: 1 },
    },
    {
      kind: "opacity",
      id: "opacity",
      label: hostText("layer.control.opacity"),
      default: 1,
    },
  ],
  source: {
    kind: "tiles",
    tiles:
      "https://gibs.earthdata.nasa.gov/wms/epsg3857/best/wms.cgi?SERVICE=WMS&REQUEST=GetMap&VERSION=1.3.0&LAYERS=VIIRS_NOAA21_Thermal_Anomalies_375m_All&STYLES=&FORMAT=image/png&TRANSPARENT=true&CRS=EPSG:3857&WIDTH=256&HEIGHT=256&BBOX={bbox-epsg-3857}&TIME={date}",
    tileSize: 256,
    maxzoom: 9,
  },
};

export default fireHotspotsViirs;
