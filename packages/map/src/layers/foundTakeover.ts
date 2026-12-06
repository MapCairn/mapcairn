// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { hasCard, type MessageCatalogue } from "@mapcairn/core";
import type { SheetTakeover } from "../chrome/Sheet/sheetBody";
import { featureTitle } from "./featureTitle";
import type { LayersInputs } from "./layersBinding";
import type { SelectedFeature } from "./layerTypes";

/** What the layers found, ready to replace the panel's content. */
export interface FoundTakeover extends SheetTakeover {
  /** Lets go of what is shown: the card, its affected area and the list. */
  readonly dismiss: () => void;
}

/**
 * What replaces the panel's content while the layers hold something found: the
 * open feature's card under the feature's title, which wins over the list it was
 * opened from, else the list of what a tap found under their number. Back goes
 * from a card to its list, and otherwise to the panel, on a map that has one.
 *
 * @param inputs What the Layers part is drawn from, or undefined without layers.
 * @param hasPanel Whether the map has panel content to go back to.
 * @returns Null while nothing is found.
 */
export function foundTakeover(
  inputs: LayersInputs | undefined,
  messages: MessageCatalogue,
  hasPanel: boolean,
): FoundTakeover | null {
  if (inputs === undefined) {
    return null;
  }
  const { layers, formatters } = inputs;
  const { selected, choices } = layers;
  const dismissal = (shown: SelectedFeature) => () => {
    layers.hideDetail();
    layers.select(shown.layer.definition.id, null);
  };
  const toPanel = (press: () => void) =>
    hasPanel
      ? { label: messages.t("chrome.sheet.back", {}), press }
      : undefined;
  if (selected && hasCard(selected.layer.definition)) {
    const { definition } = selected.layer;
    const dismiss = dismissal(selected);
    return {
      key: JSON.stringify(["card", definition.id, selected.feature.id]),
      title: featureTitle(definition, selected.feature, formatters, {
        now: layers.now(),
        catalogue: messages,
      }),
      found: inputs,
      back: choices
        ? {
            label: messages.t("layers.card.back", {}),
            press: () => layers.backToChoices({ focus: true }),
          }
        : toPanel(dismiss),
      dismiss,
    };
  }
  const [first] = choices ?? [];
  if (!choices || !first) {
    return null;
  }
  const dismiss = dismissal(first);
  return {
    key: "list",
    title: messages.plural("layers.choices.heading", { count: choices.length }),
    found: inputs,
    back: toPanel(dismiss),
    dismiss,
  };
}
