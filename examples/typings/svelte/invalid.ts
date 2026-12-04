// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
type MapProps = svelteHTML.IntrinsicElements["mapcairn-map"];

export const props: MapProps = {
  zomm: 9,
  "on:mapcairn-click": (event) => event.detail.nope,
};
