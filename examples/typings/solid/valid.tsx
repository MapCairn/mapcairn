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
      prop:services={props.services}
      prop:about={{
        heading: "About",
        text: "A map of the city.",
        link: { href: "https://example.org", label: "The city" },
      }}
      on:mapcairn-click={(event) => event.detail.lat.toFixed(2)}
      on:mapcairn-view-change={(event) => event.detail.zoom.toFixed(2)}
      on:mapcairn-feature-click={(event) => event.detail.hits.length}
      on:mapcairn-error={(event) => event.detail.message}
      on:mapcairn-notice-action={(event) => event.detail.notice}
      on:mapcairn-ready={(event) => event.detail}
    />
  );
}
