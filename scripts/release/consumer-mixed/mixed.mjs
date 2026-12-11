// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
// Draws the skeleton with the umbrella's `createFakeServices` and the function
// from `@mapcairn/map`, which an app that lists both does. If the umbrella had
// installed its own copy of `map` or `core`, the names would not be the same
// object. Prints the markup and what it compared.

import { createMapLibreMapAdapter as adapterOfPackage } from "@mapcairn/adapter-maplibre";
import { createFakeServices as createFakeServicesOfCore } from "@mapcairn/core";
import { chromeSkeletonCopy, chromeSkeletonHtml } from "@mapcairn/map";
import {
  createFakeServices,
  chromeSkeletonHtml as umbrellaChromeSkeletonHtml,
} from "@mapcairn/sdk";
import { createMapLibreMapAdapter as adapterOfUmbrella } from "@mapcairn/sdk/adapter-maplibre";

const html = chromeSkeletonHtml({
  copy: chromeSkeletonCopy(createFakeServices().messages),
  tools: ["search", "locate"],
});
process.stdout.write(
  JSON.stringify({
    html,
    sameChrome: umbrellaChromeSkeletonHtml === chromeSkeletonHtml,
    sameServices: createFakeServices === createFakeServicesOfCore,
    sameAdapter: adapterOfUmbrella === adapterOfPackage,
  }),
);
