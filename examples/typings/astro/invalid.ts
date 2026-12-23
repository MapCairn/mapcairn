// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
type MapProps = astroHTML.JSX.IntrinsicElements["mapcairn-map"];

export const misspelledProperty: MapProps = { zomm: 9 };
export const wrongTheme: MapProps = { theme: "blue" };
export const wrongZoom: MapProps = { zoom: true };
