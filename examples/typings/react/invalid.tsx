// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
export function CityMaps() {
  return (
    <>
      <mapcairn-map zomm={9} />
      <mapcairn-map theme="blue" />
      <mapcairn-map zoom={true} />
      <mapcairn-map services={5} />
      <mapcairn-map about="text" />
      <mapcairn-map onmapcairn-click={(event) => event.detail.nope} />
    </>
  );
}
