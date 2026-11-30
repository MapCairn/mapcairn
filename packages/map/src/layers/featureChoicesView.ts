// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import {
  type FormatterRegistry,
  isFeedLayer,
  type MessageCatalogue,
  resolveText,
} from "@mapcairn/core";
import { featureTitle } from "./featureTitle";
import { featureGlyphSpec, type GlyphSpec } from "./glyphSpec";
import type { SelectedFeature } from "./useDataLayers";

/** The largest radius a row's glyph is drawn at, in CSS pixels, so it fits the row. */
export const CHOICE_GLYPH_MAX_RADIUS = 8;

/** What {@link featureChoicesView} reads. */
export interface FeatureChoicesInput {
  /** The features found together, topmost first. */
  readonly choices: readonly SelectedFeature[];
  readonly formatters: FormatterRegistry;
  readonly messages: MessageCatalogue;
  /** The time the titles' formatters read, in milliseconds. */
  readonly now: number;
}

/** One row of the list. */
export interface FeatureChoiceRow {
  /** Unique in the list: the layer's id and the feature's, which alone may repeat across layers. */
  readonly key: string;
  readonly title: string;
  readonly layerName: string;
  /** The glyph the map draws for the feature; none for one found by a tap, which has no style. */
  readonly glyph: GlyphSpec | null;
}

/** Everything the list says, looked up and filled, as plain data. */
export interface FeatureChoicesView {
  readonly heading: string;
  readonly close: string;
  readonly hint: string;
  /** The words a screen reader adds after each row. */
  readonly openDetails: string;
  readonly rows: readonly FeatureChoiceRow[];
}

/** The list a tap opens when it finds several features together. */
export function featureChoicesView({
  choices,
  formatters,
  messages,
  now,
}: FeatureChoicesInput): FeatureChoicesView {
  const context = { now, catalogue: messages };
  return {
    heading: messages.plural("layers.choices.heading", {
      count: choices.length,
    }),
    close: messages.t("layers.choices.close", {}),
    hint: messages.t("layers.choices.hint", {}),
    openDetails: messages.t("layers.choices.openDetails", {}),
    rows: choices.map(({ layer, feature }) => {
      const { definition } = layer;
      return {
        key: `${definition.id}\u0000${feature.id}`,
        title: featureTitle(definition, feature, formatters, context),
        layerName: resolveText(messages, definition.name),
        glyph: isFeedLayer(definition)
          ? featureGlyphSpec(definition, feature.fields, messages, {
              maxRadius: CHOICE_GLYPH_MAX_RADIUS,
            })
          : null,
      };
    }),
  };
}
