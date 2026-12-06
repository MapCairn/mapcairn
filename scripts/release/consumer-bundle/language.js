// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { mountMap } from "./mapcairn/browser.js";
import { AFRIKAANS } from "./mapcairn/languages-af.js";

// The pack is the umbrella's own file, loaded as a page with no build step loads it.
mountMap(document.getElementById("map"), {
  languages: [AFRIKAANS],
  language: "af",
});
