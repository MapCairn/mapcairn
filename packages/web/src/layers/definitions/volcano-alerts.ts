// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import type { FeedLayerDefinition } from "@mapcairn/core";
import { hostText } from "../../i18n/hostMessages";
import { GDACS_ALERTS } from "./gdacs/alerts";

/**
 * GDACS volcano alerts. The event type `VO` comes from GDACS's documentation
 * and had no events when this was written (to confirm when one appears); a
 * wrong code only means the empty state.
 */
const volcanoAlerts: FeedLayerDefinition = {
  ...GDACS_ALERTS,
  id: "volcano-alerts",
  name: hostText("layer.volcano-alerts.name"),
  description: hostText("layer.volcano-alerts.description"),
  group: hostText("layer.group.earthquakesAndVolcanoes"),
  source: { ...GDACS_ALERTS.source, filter: { field: "type", in: ["VO"] } },
  emptyText: hostText("layer.volcano-alerts.emptyText"),
};

export default volcanoAlerts;
