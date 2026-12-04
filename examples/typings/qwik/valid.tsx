// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
export function CityMap() {
  return (
    <mapcairn-map
      latitude={-33.9}
      longitude="18.4"
      zoom={9}
      tools="search measure"
      region-id="map"
      main-landmark
      class="city-map"
      on-mapcairn-click$={(event) => event.detail.lat.toFixed(2)}
    />
  );
}
