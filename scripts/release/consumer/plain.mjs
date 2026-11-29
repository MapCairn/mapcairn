// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
// Loads the installed packages in plain Node, with no bundler and no
// conditions, and draws the skeleton of the controls with them. Prints the
// markup.

import { createFakeServices } from "@mapcairn/core";
import { chromeSkeletonCopy, chromeSkeletonHtml } from "@mapcairn/map";
import { tokens } from "@mapcairn/theme";

const html = chromeSkeletonHtml({
  copy: chromeSkeletonCopy(createFakeServices().messages),
});
process.stdout.write(JSON.stringify({ html, fontFamily: tokens.type.family }));
