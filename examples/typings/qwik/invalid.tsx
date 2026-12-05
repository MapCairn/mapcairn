// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
export function CityMaps() {
  return (
    <>
      <mapcairn-map zomm={9} />
      <mapcairn-map theme="blue" />
      <mapcairn-map zoom={true} />
      <mapcairn-map on-mapcairn-click$={(event) => event.detail.nope} />
    </>
  );
}
