// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import type { FeedLayerDefinition } from "@mapcairn/core";
import { hostText } from "../../i18n/hostMessages";
import { GDACS_ALERTS } from "./gdacs/alerts";

/**
 * GDACS drought alerts. The event type `DR` comes from GDACS's documentation
 * and had no events when this was written (to confirm when one appears); a
 * wrong code only means the empty state.
 */
const droughtAlerts: FeedLayerDefinition = {
  ...GDACS_ALERTS,
  id: "drought-alerts",
  name: hostText("layer.drought-alerts.name"),
  description: hostText("layer.drought-alerts.description"),
  group: hostText("layer.group.floodsStormsAndDroughts"),
  source: { ...GDACS_ALERTS.source, filter: { field: "type", in: ["DR"] } },
  emptyText: hostText("layer.drought-alerts.emptyText"),
};

export default droughtAlerts;
