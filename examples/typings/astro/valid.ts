// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
type MapProps = astroHTML.JSX.IntrinsicElements["mapcairn-map"];

export const props: MapProps = {
  latitude: -33.9,
  longitude: "18.4",
  zoom: 9,
  tools: "search measure",
  "region-id": "map",
  "main-landmark": true,
  class: "city-map",
};
