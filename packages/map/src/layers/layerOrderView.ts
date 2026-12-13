// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { type MessageCatalogue, resolveText } from "@mapcairn/core";
import type { DataLayerState } from "./layerTypes";

/** The fewest layers that make an order worth showing. */
const MIN_LAYERS = 2;

/** A Move up or Move down button: its accessible name, and whether it does nothing. */
export interface OrderButton {
  readonly label: string;
  /** True at the end the move would pass: the button stays, with `aria-disabled`. */
  readonly disabled: boolean;
}

/** One layer in the Order on the map list. */
export interface OrderRow {
  /** The layer's id. */
  readonly id: string;
  /** The layer's name as the person reads it. */
  readonly name: string;
  readonly up: OrderButton;
  readonly down: OrderButton;
}

/** What the Order on the map list says and lists. */
export interface LayerOrderView {
  readonly title: string;
  /** Top of the map first. */
  readonly rows: readonly OrderRow[];
}

/**
 * The Order on the map list for the layers that are on, top of the map first
 * (`DataLayers.order`), or null while fewer than two are on, because one layer
 * has no order to change.
 */
export function layerOrderView(
  order: readonly DataLayerState[],
  messages: MessageCatalogue,
): LayerOrderView | null {
  if (order.length < MIN_LAYERS) {
    return null;
  }
  const last = order.length - 1;
  return {
    title: messages.t("layers.order.title", {}),
    rows: order.map(({ definition }, index) => {
      const name = resolveText(messages, definition.name);
      return {
        id: definition.id,
        name,
        up: {
          label: messages.t("layers.order.up", { name }),
          disabled: index === 0,
        },
        down: {
          label: messages.t("layers.order.down", { name }),
          disabled: index === last,
        },
      };
    }),
  };
}
