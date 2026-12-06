// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import {
  announceShowingFeature,
  canSaveFeatures,
  cardOf,
  type FeatureFileFormat,
  type FileSaver,
  type FormatterRegistry,
  formatTemplate,
  hasCard,
  type LayerFeature,
  type Message,
  type MessageCatalogue,
  resolveText,
} from "@mapcairn/core";
import type { Announce } from "../ui/LiveRegion/announcer";
import type { DataLayers } from "./dataLayers";
import { dayChange } from "./dayChange";
import { featureFile, type SaveOutcome, saveOutcome } from "./featureFile";
import type { DataLayerState } from "./layerTypes";
import {
  type RevealGeometry,
  type RevealMap,
  showFeatureOnMap,
} from "./reveal";

/** The length of the day at the start of an ISO date and time, `YYYY-MM-DD`. */
const DAY_LENGTH = 10;

/**
 * Takes a day chosen in a date and time control: asks the layer for that day
 * at the time of day it had.
 *
 * @returns What to announce when the control moved the time, otherwise null.
 *   A control that is not a date and time, or a day it does not offer,
 *   changes nothing.
 */
export function changeLayerDay(
  layers: Pick<DataLayers, "now" | "setControl">,
  { definition, controls }: DataLayerState,
  controlId: string,
  day: string,
): Message | null {
  const control = definition.controls.find(
    (candidate) => candidate.id === controlId,
  );
  if (control?.kind !== "datetime") {
    return null;
  }
  const change = dayChange(
    control,
    controls[controlId] ?? "",
    day,
    layers.now(),
  );
  if (change === null) {
    return null;
  }
  layers.setControl(definition.id, controlId, change.slot);
  return change.moved;
}

/** What {@link saveLayerFeatures} needs besides the layer and the file type. */
export interface SaveLayerPorts {
  readonly saver: FileSaver;
  readonly messages: MessageCatalogue;
  /** The time of the save, whose UTC day names the file. */
  readonly now: number;
}

/**
 * Saves the features a layer holds to a file.
 *
 * @returns What to tell the person once the saver has answered, or null for a
 *   layer that does not allow saving, which saves nothing.
 */
export async function saveLayerFeatures(
  { definition, features }: DataLayerState,
  type: FeatureFileFormat,
  { saver, messages, now }: SaveLayerPorts,
): Promise<SaveOutcome | null> {
  if (!canSaveFeatures(definition)) {
    return null;
  }
  const name = resolveText(messages, definition.name);
  const savedOn = new Date(now).toISOString().slice(0, DAY_LENGTH);
  const { file, set } = featureFile(definition, features, name, savedOn, type);
  const result = await saver.save(file);
  return saveOutcome(result.ok, set, name, file.filename);
}

/** What {@link showingFeature} formats a card's title with. */
export interface TitleContext {
  readonly formatters: FormatterRegistry;
  readonly messages: MessageCatalogue;
  readonly now: number;
}

/** What is said when the map shows a feature: its card's title, or "the feature" when it has none. */
export function showingFeature(
  layer: DataLayerState | undefined,
  feature: LayerFeature,
  { formatters, messages, now }: TitleContext,
): Message {
  const title =
    layer && hasCard(layer.definition)
      ? formatTemplate(
          cardOf(layer.definition).title,
          feature.fields,
          formatters,
          { now, catalogue: messages },
        )
      : null;
  return announceShowingFeature(title ?? messages.t("layers.theFeature", {}));
}

/** What {@link showFeature} reaches the layers, the map and the page with. */
export interface ShowFeaturePorts {
  readonly layers: DataLayers;
  readonly messages: MessageCatalogue;
  /** The map to move, or null where there is none. */
  readonly map: RevealMap | null;
  /** Where the chrome covers the map, and the page's reading direction. */
  readonly geometry: RevealGeometry;
  readonly formatters: FormatterRegistry;
  readonly announce: Announce | undefined;
  /** Called last, so the host can make room for the map. */
  readonly onShowOnMap: (() => void) | undefined;
}

/** "Show on map": opens the feature's card, moves the map to it and says so. */
export function showFeature(
  {
    layers,
    messages,
    map,
    geometry,
    formatters,
    announce,
    onShowOnMap,
  }: ShowFeaturePorts,
  layerId: string,
  feature: LayerFeature,
): void {
  layers.select(layerId, feature.id);
  if (map) {
    showFeatureOnMap(map, feature, geometry);
  }
  announce?.(
    showingFeature(
      layers.layers.find((layer) => layer.definition.id === layerId),
      feature,
      { formatters, messages, now: layers.now() },
    ),
    { priority: "polite" },
  );
  onShowOnMap?.();
}
