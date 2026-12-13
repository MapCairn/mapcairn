// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
/**
 * The element display rule of the stylesheet's `mapcairn` layer: elements that
 * carry the marker the mount writes (`data-mapcairn`) under a tag name the
 * stylesheet does not know, with an app's own rules in a layer ordered before
 * it, in a layer ordered after it and in no layer.
 */

import "./display.css";
import "../../src/ui/primitives.css";

for (const kind of ["plain", "early", "late", "unlayered", "hidden"]) {
  const element = document.createElement("site-map");
  element.setAttribute("data-mapcairn", "");
  element.dataset.case = kind;
  if (kind === "hidden") {
    element.hidden = true;
  }
  document.body.append(element);
}
