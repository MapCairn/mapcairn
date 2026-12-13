// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import {
  type DefinitionText,
  type MessageCatalogue,
  resolveText,
} from "@mapcairn/core";
import { answersTap } from "./answersTap";
import { MAX_IDENTIFY_LAYERS } from "./identifyRun";
import type { DataLayerState, TurnedOff } from "./layerTypes";

/** One heading of the Layers section: the words shown, a key for its element, and the layers under it. */
export interface LayerGroup {
  readonly heading: string;
  /** The id of the group's first layer: it does not change with the language or when a later layer joins, so the group's element is kept. */
  readonly key: string;
  readonly items: readonly DataLayerState[];
  /** The group's layers that are on. */
  readonly enabledIds: readonly string[];
  /** Whether the Undo on offer belongs to this group. */
  readonly holdsUndo: boolean;
  /**
   * The ids of the layers that are on and carry a disclaimer an earlier layer
   * that is on in the group already shows, so a note the layers share is said
   * once for the group.
   */
  readonly repeatedDisclaimerIds: readonly string[];
}

/** What the Layers section says and lists around the parts that draw themselves. */
export interface LayersSectionContent {
  /** The line above the layers, or null for none. */
  readonly intro: string | null;
  /** Whether the catalogue is loading, which marks the section busy. */
  readonly busy: boolean;
  /** The line that names the cap on one tap, or null while no more layers answer a tap than it asks. */
  readonly identifyCap: string | null;
  /** Every layer that is on. */
  readonly enabledIds: readonly string[];
  readonly groups: readonly LayerGroup[];
}

/** What {@link layersSectionContent} reads. */
export interface LayersSectionContentInput {
  readonly layers: readonly DataLayerState[];
  /** The batch Undo would turn back on, or null. */
  readonly turnedOff: TurnedOff | null;
  /** Whether the catalogue is loading. */
  readonly loading: boolean;
  /** The line above the layers in place of the catalogue's; an empty one leaves it out. */
  readonly intro: string | undefined;
  readonly messages: MessageCatalogue;
}

type Heading = Pick<LayerGroup, "heading" | "key" | "items">;

/** The ids of the layers that are on. */
function enabledOf(layers: readonly DataLayerState[]): string[] {
  return layers
    .filter((layer) => layer.enabled)
    .map((layer) => layer.definition.id);
}

/**
 * Layers grouped by the heading their definitions' `group` reads as in the
 * active language, in the order groups first appear. Grouping by the words
 * keeps one heading for layers that name the group with a key, a host text
 * or plain text that read the same.
 */
function byGroup(
  layers: readonly DataLayerState[],
  resolve: (text: DefinitionText) => string,
): Heading[] {
  const groups = new Map<string, DataLayerState[]>();
  for (const layer of layers) {
    const heading = resolve(layer.definition.group);
    const group = groups.get(heading) ?? [];
    group.push(layer);
    groups.set(heading, group);
  }
  return [...groups].map(([heading, items]) => ({
    heading,
    key: (items[0] as DataLayerState).definition.id,
    items,
  }));
}

/**
 * The layers of a group whose disclaimer reads the same as that of an earlier
 * layer that is on, in the active language.
 */
function repeatedDisclaimers(
  items: readonly DataLayerState[],
  resolve: (text: DefinitionText) => string,
): string[] {
  const seen = new Set<string>();
  const repeated: string[] = [];
  for (const { definition, enabled } of items) {
    if (!enabled || definition.disclaimer === undefined) {
      continue;
    }
    const note = resolve(definition.disclaimer);
    if (seen.has(note)) {
      repeated.push(definition.id);
    }
    seen.add(note);
  }
  return repeated;
}

/**
 * The key of the group whose layers the turn-off Undo would bring back, or
 * undefined for none (or for the action that covered every layer). The
 * first group, in order, that holds any of the offer's layers, so the row
 * stays put when a layer joins the group or the language merges or splits
 * headings.
 */
function groupHoldingUndo(
  groups: readonly Heading[],
  turnedOff: TurnedOff | null,
): string | undefined {
  if (turnedOff === null || turnedOff.group === null) {
    return undefined;
  }
  const offered = new Set(turnedOff.ids);
  return groups.find(({ items }) =>
    items.some((layer) => offered.has(layer.definition.id)),
  )?.key;
}

/** What the Layers section shows for these layers, in the active language. */
export function layersSectionContent({
  layers,
  turnedOff,
  loading,
  intro,
  messages,
}: LayersSectionContentInput): LayersSectionContent {
  const resolve = (text: DefinitionText) => resolveText(messages, text);
  const groups = byGroup(layers, resolve);
  const undoKey = groupHoldingUndo(groups, turnedOff);
  const shownIntro = intro ?? messages.t("layers.intro", {});
  return {
    intro: shownIntro === "" ? null : shownIntro,
    busy: loading,
    identifyCap:
      layers.filter(answersTap).length > MAX_IDENTIFY_LAYERS
        ? messages.plural("layers.identify.cap", { count: MAX_IDENTIFY_LAYERS })
        : null,
    enabledIds: enabledOf(layers),
    groups: groups.map((group) => ({
      ...group,
      enabledIds: enabledOf(group.items),
      holdsUndo: group.key === undoKey,
      repeatedDisclaimerIds: repeatedDisclaimers(group.items, resolve),
    })),
  };
}
