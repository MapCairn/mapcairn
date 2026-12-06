// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
type MapProps = astroHTML.JSX.IntrinsicElements["mapcairn-map"];

export const props: MapProps = {
  latitude: -33.9,
  longitude: "18.4",
  zoom: 9,
  tools: "search draw commands",
  "region-id": "map",
  "main-landmark": true,
  class: "city-map",
};
