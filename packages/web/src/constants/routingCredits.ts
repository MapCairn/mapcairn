// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import type { RoutingCredit } from "@mapcairn/core";

/**
 * The credits for a route or travel-time area on the map: OpenStreetMap, whose
 * data the routing service uses, the service itself, and a link to OpenStreetMap's
 * Fix the map page, which the service's usage terms ask for. The routing
 * provider carries them (`ValhallaRoutingProvider.credits`) and the map lists
 * them only while a result is drawn, because nothing else on the map comes from
 * that service. The wording of the first matches the basemap credits, so the
 * credits list it once. The last is a message key, so it reads in the language
 * in use.
 */
export const ROUTING_CREDITS: readonly RoutingCredit[] = [
  {
    text: "© OpenStreetMap contributors",
    url: "https://www.openstreetmap.org/copyright",
  },
  {
    text: "Routing by Valhalla, run by FOSSGIS",
    url: "https://valhalla1.openstreetmap.de",
  },
  {
    text: "host.credits.fixTheMap",
    url: "https://www.openstreetmap.org/fixthemap",
  },
];
