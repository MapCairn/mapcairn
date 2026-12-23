// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
type MapProps = svelteHTML.IntrinsicElements["mapcairn-map"];

export const misspelledProperty: MapProps = { zomm: 9 };
export const wrongTheme: MapProps = { theme: "blue" };
export const wrongZoom: MapProps = { zoom: true };
export const wrongServices: MapProps = { services: 5 };
export const wrongAbout: MapProps = { about: "text" };
export const wrongEventField: MapProps = {
  "on:mapcairn-click": (event) => event.detail.nope,
};
export const misspelledEvent: MapProps = {
  "on:mapcairn-clik": () => undefined,
};
