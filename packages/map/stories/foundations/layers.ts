// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { tokenValues, type ZLayerName, zLayer } from "@mapcairn/theme";
import * as styles from "./Foundations.css";
import { dataTable, make, page, section } from "./page";

/** Each card sits this far below and beside the one under it, so every layer shows. */
const BLOCK_STEP = "2.25rem";
const INLINE_STEP = "1rem";

/** A card drawn at its layer's z-index, offset by its place in the stack. */
function stackCard(name: ZLayerName, place: number): HTMLElement {
  const card = make("li", styles.stackCard, name);
  card.style.zIndex = zLayer(name);
  card.style.marginBlockStart = `calc(${place} * ${BLOCK_STEP})`;
  card.style.marginInlineStart = `calc(${place} * ${INLINE_STEP})`;
  return card;
}

/** The layers page: the stacking order and each layer's value. */
export function layersPage(): HTMLElement {
  const { zLayerOrder, zIndex } = tokenValues;
  return page(
    "Layers",
    "Name a layer with zLayer and never write a z-index; the stack below draws each layer at its own value, lowest first.",
    section("Stack", make("ul", styles.stack, ...zLayerOrder.map(stackCard))),
    section(
      "Order",
      dataTable({
        caption: "Z layers, bottom to top",
        headers: ["Layer", "Value"],
        rows: zLayerOrder.map((name) => [name, zIndex[name]]),
      }),
    ),
  );
}
