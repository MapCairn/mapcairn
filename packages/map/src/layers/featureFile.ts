// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import {
  creditLines,
  type FeatureFileFormat,
  type FeatureFileInfo,
  type FeedLayerDefinition,
  featuresToCsv,
  featuresToGeoJsonText,
  type LayerFeature,
  type Message,
  message,
  type SavedFeatureSet,
  type SavedFile,
  savedFeatureSet,
  savedFileName,
} from "@mapcairn/core";

/** What each file type is saved as. */
const FILE_TYPES: Record<
  FeatureFileFormat,
  { readonly mimeType: string; readonly build: typeof featuresToCsv }
> = {
  geojson: { mimeType: "application/geo+json", build: featuresToGeoJsonText },
  csv: { mimeType: "text/csv;charset=utf-8", build: featuresToCsv },
};

/** The first characters of the day a file is saved on, which are its year. */
const YEAR_LENGTH = 4;

/** A file to save and the features it holds. */
export interface FeatureFile {
  /** The file, built from the features in memory. */
  readonly file: SavedFile;
  /** The features that went into it, and whether the cap cut any. */
  readonly set: SavedFeatureSet;
}

/**
 * Builds the file for a layer's features: up to the cap, in the order they
 * came, with the layer's credits (their `{year}` taken from the day) and the
 * day in it. Nothing is requested again.
 *
 * @param definition The layer that holds the features.
 * @param features The decoded features in memory.
 * @param name The layer's name in the active language.
 * @param savedOn The day to write in the file, `YYYY-MM-DD` in UTC.
 * @param type Which file type to build.
 */
export function featureFile(
  definition: FeedLayerDefinition,
  features: readonly LayerFeature[],
  name: string,
  savedOn: string,
  type: FeatureFileFormat,
): FeatureFile {
  const set = savedFeatureSet(features);
  const info: FeatureFileInfo = {
    layerName: name,
    credits: creditLines(definition.attribution, savedOn.slice(0, YEAR_LENGTH)),
    savedOn,
  };
  return {
    set,
    file: {
      filename: savedFileName(definition.id, savedOn, type),
      mimeType: FILE_TYPES[type].mimeType,
      content: FILE_TYPES[type].build(set.kept, info),
    },
  };
}

/** What is said once the saver has answered, and how urgently. */
export interface SaveOutcome {
  /** The words. */
  readonly said: Message;
  /** A saved file is announced politely, a failure assertively. */
  readonly priority: "polite" | "assertive";
}

/**
 * What to tell the person when the saver answers: how many features the file
 * holds and how many the cap left out, or that the save failed.
 */
export function saveOutcome(
  ok: boolean,
  set: SavedFeatureSet,
  name: string,
  filename: string,
): SaveOutcome {
  if (!ok) {
    return { said: message("layers.save.failed", {}), priority: "assertive" };
  }
  if (set.capped) {
    return {
      said: message("layers.save.doneCapped", {
        count: set.kept.length,
        total: set.total,
        name,
        filename,
      }),
      priority: "polite",
    };
  }
  return {
    said: message("layers.save.done", {
      count: set.kept.length,
      name,
      filename,
    }),
    priority: "polite",
  };
}
