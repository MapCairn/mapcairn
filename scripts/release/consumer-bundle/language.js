// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { mountMap } from "./mapcairn/browser.js";

// A language the page supplies itself: a tag, a name and the text it changes. A page with no build step needs nothing from the package for it.
const ACCENTED_ENGLISH = {
  tag: "en-XA",
  label: "English (accented)",
  messages: { "chrome.endStack.zoomIn": "Zööm íñ" },
};

mountMap(document.getElementById("map"), {
  languages: [ACCENTED_ENGLISH],
  language: "en-XA",
});
