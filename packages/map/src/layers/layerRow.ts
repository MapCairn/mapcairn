// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { memoLast } from "../lit/memoLast";
import {
  clockKey,
  type LayerItemView,
  type LayerItemViewInput,
  layerItemView,
} from "./layerItemView";

/** What {@link LayerRow.view} reads: what the item's view reads, less what the row keeps itself. */
export type LayerRowInput = Omit<LayerItemViewInput, "showAll" | "expanded">;

/**
 * What the Layers section keeps for one layer on the page: whether its list
 * shows every row, whether its disclosure is open, what its last save said, and
 * the view of its item. Turning the layer off takes its list and disclosure off
 * the page, and the save buttons go with it or when no features are left to
 * save, so each starts afresh.
 */
export class LayerRow {
  /** Whether the list shows every row and not a page. */
  showAll = false;
  /** Whether the person has opened the layer's disclosure. */
  expanded = false;
  /** What happened to the last save; null before there has been one. */
  outcome: string | null = null;

  readonly #view = memoLast<LayerItemView>();

  /**
   * What the layer's item draws. It is rebuilt only when what it reads
   * changes. The clock changes all the time, but what it decides is the range
   * of each date and time control: while those stand, the view is the same. A
   * list row's relative time is as of the last time the layer changed.
   */
  view(input: LayerRowInput): LayerItemView {
    const { layer, messages, online, formatters, now, repeatsDisclaimer } =
      input;
    if (!layer.enabled) {
      this.showAll = false;
      this.expanded = false;
    }
    const { showAll, expanded } = this;
    const view = this.#view(
      [
        layer,
        messages,
        online,
        formatters,
        clockKey(layer.definition, now),
        showAll,
        expanded,
        repeatsDisclaimer,
      ],
      () => layerItemView({ ...input, showAll, expanded }),
    );
    if (view.details?.save == null) {
      this.outcome = null;
    }
    return view;
  }
}
