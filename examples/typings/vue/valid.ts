// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import type { GlobalComponents } from "vue";

type MapProps = InstanceType<GlobalComponents["mapcairn-map"]>["$props"];

export const props: MapProps = {
  latitude: -33.9,
  longitude: "18.4",
  zoom: 9,
  tools: "search measure",
  "region-id": "map",
  "main-landmark": true,
  about: {
    heading: "About",
    text: "A map of the city.",
    link: { href: "https://example.org", label: "The city" },
  },
};

export const emit: InstanceType<GlobalComponents["mapcairn-map"]>["$emit"] = (
  _event,
  payload,
) => payload;
