// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
export function CityMap() {
  return (
    <mapcairn-map zomm={9} on-mapcairn-click$={(event) => event.detail.nope} />
  );
}
