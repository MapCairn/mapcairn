// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
type MapProps = astroHTML.JSX.IntrinsicElements["mapcairn-map"];

export const misspeltProperty: MapProps = { zomm: 9 };
export const wrongTheme: MapProps = { theme: "blue" };
export const wrongZoom: MapProps = { zoom: true };
