// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import type { MapCairnMapProps } from "@mapcairn/sdk";

export function CityMap(props: { services: MapCairnMapProps["services"] }) {
  return (
    <mapcairn-map
      latitude={-33.9}
      longitude="18.4"
      zoom={9}
      tools="search draw commands"
      region-id="map"
      main-landmark
      services={props.services}
      about={{
        heading: "About",
        text: "A map of the city.",
        link: { href: "https://example.org", label: "The city" },
      }}
      onmapcairn-click={(event) => event.detail.lat.toFixed(2)}
      onmapcairn-view-change={(event) => event.detail.zoom.toFixed(2)}
      onmapcairn-feature-click={(event) => event.detail.hits.length}
      onmapcairn-error={(event) => event.detail.message}
      onmapcairn-notice-action={(event) => event.detail.notice}
      onmapcairn-ready={(event) => event.detail}
    />
  );
}
