// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import {
  canSaveFeatures,
  type FeatureFileFormat,
  MAX_SAVED_FEATURES,
} from "@mapcairn/core";
import { useMemo, useState } from "react";
import { PrivatePart } from "../lit/PrivatePart";
import { useLoadedPrivateElements } from "../lit/usePrivateElements";
import { elementHost } from "../panels/Section/Section.css";
import {
  useFileSaver,
  useFormatMessage,
  useMessages,
  useResolveText,
} from "../services";
import { useAnnounce } from "../ui/LiveRegion";
import { featureFile, saveOutcome } from "./featureFile";
import type { SaveFeaturesElement } from "./SaveFeaturesElement";
import { saveFeaturesContent } from "./saveFeaturesContent";
import type { DataLayerState } from "./useDataLayers";

/** Props for {@link SaveFeatures}. */
export interface SaveFeaturesProps {
  /** The layer, with the features it holds. */
  readonly layer: DataLayerState;
  /** The day to write in the file, `YYYY-MM-DD` in UTC. */
  readonly savedOn: string;
}

/**
 * Buttons that save the features a layer holds as GeoJSON or CSV, for a layer
 * whose definition allows it (`saveFeatures`). Nothing is requested again:
 * the file is built from the decoded features in memory, up to
 * {@link MAX_SAVED_FEATURES}, and handed to the file saver. The outcome is
 * announced and also written beside the buttons.
 *
 * @remarks The buttons are drawn by a private element
 *   (`SaveFeaturesElement`); this part keeps the features, the file saver, the
 *   outcome and the announcement, and hands the element its words and a
 *   callback. It draws nothing for a layer that may not be saved or holds no
 *   features.
 */
export function SaveFeatures({ layer, savedOn }: SaveFeaturesProps) {
  const { definition, features } = layer;
  const saver = useFileSaver();
  const messages = useMessages();
  const resolve = useResolveText();
  const format = useFormatMessage();
  const announce = useAnnounce();
  const elements = useLoadedPrivateElements();
  const [outcome, setOutcome] = useState<string | null>(null);
  const name = resolve(definition.name);
  // A new object would draw the buttons again on every commit.
  const content = useMemo(
    () => saveFeaturesContent(messages, name),
    [messages, name],
  );
  if (
    !canSaveFeatures(definition) ||
    features.length === 0 ||
    elements.status !== "ready"
  ) {
    return null;
  }

  const save = async (type: FeatureFileFormat) => {
    const { file, set } = featureFile(
      definition,
      features,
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
    <PrivatePart<SaveFeaturesElement>
      tag={elements.value.saveFeatures}
      className={elementHost}
      configure={(buttons) => {
        buttons.layerId = definition.id;
        buttons.content = content;
        buttons.outcome = outcome;
        buttons.save = (type) => void save(type);
      }}
    />
  );
}
