// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { globalLayer, globalStyle } from "@vanilla-extract/css";

/**
 * The cascade layer every primitive's recipe sits in (see
 * `primitiveRecipe`), named `mapcairn` so an app can order its own layers
 * against it (`@layer reset, mapcairn;`). Styles outside a layer beat styles
 * inside one whatever their specificity or order, so a component's own class
 * always overrides a primitive without a doubled selector. The layer is
 * declared once, here, and every recipe that uses it imports this name.
 */
export const mapcairnLayer = globalLayer("mapcairn");

/**
 * An element that holds a drawn map is a block, under any tag name: the mount
 * marks it with `data-mapcairn`, which is the one thing the rule reads. The
 * rule has no specificity and sits in the layer, so a rule of the page's own
 * for `display` always wins, and `hidden` still hides the element. It needs no
 * inline style, so a strict Content Security Policy holds.
 */
globalStyle(":where([data-mapcairn]:not([hidden]))", {
  "@layer": { [mapcairnLayer]: { display: "block" } },
});
