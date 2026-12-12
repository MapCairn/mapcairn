// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import type { FeedLayerDefinition } from "@mapcairn/core";
import { hostText } from "../../i18n/hostMessages";
import { GDACS_ALERTS } from "./gdacs/alerts";

/** GDACS wildfire alerts (event type `WF`). */
const fireAlerts: FeedLayerDefinition = {
  ...GDACS_ALERTS,
  id: "fire-alerts",
  name: hostText("layer.fire-alerts.name"),
  description: hostText("layer.fire-alerts.description"),
  group: hostText("layer.group.fires"),
  source: { ...GDACS_ALERTS.source, filter: { field: "type", in: ["WF"] } },
  emptyText: hostText("layer.fire-alerts.emptyText"),
};

export default fireAlerts;
