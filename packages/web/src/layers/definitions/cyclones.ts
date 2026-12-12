// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import type { FeedLayerDefinition } from "@mapcairn/core";
import { hostText } from "../../i18n/hostMessages";
import { GDACS_ALERTS } from "./gdacs/alerts";

/** GDACS tropical cyclone alerts (event type `TC`), with wind speed in the severity text. */
const cyclones: FeedLayerDefinition = {
  ...GDACS_ALERTS,
  id: "cyclones",
  name: hostText("layer.cyclones.name"),
  description: hostText("layer.cyclones.description"),
  group: hostText("layer.group.floodsStormsAndDroughts"),
  source: { ...GDACS_ALERTS.source, filter: { field: "type", in: ["TC"] } },
  emptyText: hostText("layer.cyclones.emptyText"),
};

export default cyclones;
