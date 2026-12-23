// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
/**
 * The command palette state: the map of `paletteMap.ts` with a page control
 * that calls `openCommandPalette()`.
 */

import * as styles from "./palette.css";
import { createPaletteMap } from "./paletteMap";

/** `?rows=40` adds that many more commands, enough to need a scrolling list. */
const extra = Number(new URLSearchParams(location.search).get("rows") ?? 0);
const element = createPaletteMap(extra);

const opener = document.createElement("button");
opener.type = "button";
opener.textContent = "Commands";
opener.className = styles.opener;
opener.addEventListener("click", () => element.openCommandPalette());
document.body.append(element, opener);
