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
  "on:mapcairn-view-change": (event) => event.detail.zoom.toFixed(2),
  "on:mapcairn-feature-tap": (event) => event.detail.hits.length,
  "on:mapcairn-error": (event) => event.detail.message,
  "on:mapcairn-notice-action": (event) => event.detail.notice,
  "onmapcairn-click": (event) => event.detail.lat.toFixed(2),
  "onmapcairn-view-change": (event) => event.detail.zoom.toFixed(2),
  "onmapcairn-feature-tap": (event) => event.detail.hits.length,
  "onmapcairn-error": (event) => event.detail.message,
  "onmapcairn-notice-action": (event) => event.detail.notice,
};
