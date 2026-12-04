// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
type MapProps = svelteHTML.IntrinsicElements["mapcairn-map"];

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
  "on:mapcairn-click": (event) => event.detail.lat.toFixed(2),
  "onmapcairn-click": (event) => event.detail.lat.toFixed(2),
};
