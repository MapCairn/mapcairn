// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import type { RoutingCredit } from "@mapcairn/core";
import { hostMessage } from "../i18n/hostMessages";

/**
 * The credits for a route or travel-time area on the map: OpenStreetMap, whose
 * data the routing service uses, the service itself, and a link to OpenStreetMap's
 * Fix the map page, which the service's usage terms ask for. The routing
 * provider carries them (`ValhallaRoutingProvider.credits`) and the map lists
 * them only while a result is drawn, because nothing else on the map comes from
 * that service. The wording of the first matches the basemap credits, so the
 * credits list it once. The last is the site's own English text.
 */
export const ROUTING_CREDITS: readonly RoutingCredit[] = [
  {
    text: "© OpenStreetMap contributors",
    href: "https://www.openstreetmap.org/copyright",
  },
  {
    text: "Routing by Valhalla, run by FOSSGIS",
    href: "https://valhalla1.openstreetmap.de",
  },
  {
    text: hostMessage("host.credits.fixTheMap"),
    href: "https://www.openstreetmap.org/fixthemap",
  },
];
