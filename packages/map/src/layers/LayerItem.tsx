// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import {
  canSaveFeatures,
  type FeatureFileFormat,
  type FormatterRegistry,
  type LayerFeature,
} from "@mapcairn/core";
import { useId, useMemo, useState } from "react";
import { useReadingDirection } from "../hooks/useReadingDirection";
import { PrivatePart } from "../lit/PrivatePart";
import { useLoadedPrivateElements } from "../lit/usePrivateElements";
import { elementHost } from "../panels/Section/Section.css";
import {
  useFileSaver,
  useFormatMessage,
  useMessages,
  useOnline,
  useResolveText,
} from "../services";
import { useAnnounce } from "../ui/LiveRegion";
import { dayChange } from "./dayChange";
import { featureFile, saveOutcome } from "./featureFile";
import type { LayerItemElement } from "./LayerItemElement";
import * as styles from "./Layers.css";
import { clockKey, layerItemView } from "./layerItemView";
import type { DataLayerState, DataLayers } from "./useDataLayers";

/** Props for {@link LayerItem}. */
export interface LayerItemProps {
  /** The layer to show, with its state. */
  readonly layer: DataLayerState;
  /** The layers state, for the actions the item offers (turn on, sort, retry). */
  readonly layers: DataLayers;
  /** The formatters the layer's list and card templates may name. */
  readonly formatters: FormatterRegistry;
  /** Called with a feature when the person chooses Show on map for it. */
  readonly onShow: (layerId: string, feature: LayerFeature) => void;
}

/**
 * One layer in the Layers section: its switch, and while it is on, its
 * status, controls, legend, disclaimer, list and save buttons. Everything
 * comes from the definition.
 *
 * @remarks The `li` is this part's, so nothing sits between the section's
 *   list and the item, and a private element (`LayerItemElement`) draws
 *   everything inside it. This part looks the words up (`layerItemView`),
 *   keeps what needs a service (the device being online, the announcements,
 *   the file saver) and what the layer being turned off ends (the list
 *   showing every row, the outcome of the last save), and hands the element
 *   the view and its callbacks. The view is rebuilt only when what it reads
 *   changes, so a commit that changes none of it draws nothing.
 */
export function LayerItem({
  layer,
  layers,
  formatters,
  onShow,
}: LayerItemProps) {
  const { definition, enabled } = layer;
  const messages = useMessages();
  const online = useOnline();
  const direction = useReadingDirection();
  const announce = useAnnounce();
  const saver = useFileSaver();
  const format = useFormatMessage();
  const resolve = useResolveText();
  const idPrefix = useId();
  const elements = useLoadedPrivateElements();
  const [showAll, setShowAll] = useState(false);
  const [outcome, setOutcome] = useState<string | null>(null);
  const now = layers.now();
  const clock = clockKey(definition, now);
  // The clock changes on every render, but what it decides is the range of
  // each date and time control: while those stand, the view is the same, so a
  // new object would draw the item again on every commit for nothing. A list
  // row's relative time is as of the last time the layer changed.
  // biome-ignore lint/correctness/useExhaustiveDependencies: `now` matters only through `clock`, which is a dependency.
  const view = useMemo(
    () => layerItemView({ layer, messages, online, formatters, now, showAll }),
    [layer, messages, online, formatters, clock, showAll],
  );

  // Turning the layer off takes its list off the page, and the save buttons go
  // with it or when no features are left to save, so each starts afresh.
  if (!enabled && showAll) {
    setShowAll(false);
  }
  if (view.details?.save == null && outcome !== null) {
    setOutcome(null);
  }

  const changeDay = (controlId: string, day: string) => {
    const control = definition.controls.find(
      (candidate) => candidate.id === controlId,
    );
    if (control?.kind !== "datetime") {
      return;
    }
    const change = dayChange(
      control,
      layer.controls[controlId] ?? "",
      day,
      layers.now(),
    );
    if (change === null) {
      return;
    }
    layers.setControl(definition.id, controlId, change.slot);
    if (change.moved !== null) {
      announce(change.moved);
    }
  };

  const save = async (type: FeatureFileFormat) => {
    if (!canSaveFeatures(definition)) {
      return;
    }
    const name = resolve(definition.name);
    const savedOn = new Date(layers.now()).toISOString().slice(0, 10);
    const { file, set } = featureFile(
      definition,
      layer.features,
      name,
      savedOn,
      type,
    );
    const result = await saver.save(file);
    const { said, priority } = saveOutcome(result.ok, set, name, file.filename);
    setOutcome(format(said));
    announce(said, { priority });
  };

  return (
    <li className={styles.layerItem} data-testid={`layer-${definition.id}`}>
      {elements.status === "ready" ? (
        <PrivatePart<LayerItemElement>
          tag={elements.value.layerItem}
          className={elementHost}
          configure={(item) => {
            item.view = view;
            item.idPrefix = idPrefix;
            item.direction = direction;
            item.outcome = outcome;
            item.setEnabled = (on) => layers.setEnabled(definition.id, on);
            item.retry = () => layers.retry(definition.id);
            item.setControl = (controlId, value) =>
              layers.setControl(definition.id, controlId, value);
            item.changeDay = changeDay;
            item.setSort = (sortId) => layers.setSort(definition.id, sortId);
            item.show = (index) => {
              const feature = layer.sorted[index];
              if (feature !== undefined) {
                onShow(definition.id, feature);
              }
            };
            item.showAll = () => setShowAll(true);
            item.save = (type) => void save(type);
          }}
        />
      ) : null}
    </li>
  );
}
