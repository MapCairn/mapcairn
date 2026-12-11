// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
// Loads the installed packages in plain Node, with no bundler and no
// conditions, and draws the skeleton of the controls with them. Prints the
// markup.

import { createFakeServices } from "@mapcairn/core";
import { chromeSkeletonCopy, chromeSkeletonHtml } from "@mapcairn/map";
import { tokens } from "@mapcairn/theme";

const html = chromeSkeletonHtml({
  copy: chromeSkeletonCopy(createFakeServices().messages),
  tools: ["search", "locate"],
});
process.stdout.write(JSON.stringify({ html, fontFamily: tokens.type.family }));
