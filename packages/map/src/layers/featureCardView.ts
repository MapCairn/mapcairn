// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import {
  cardOf,
  type DetailSource,
  type FormatterRegistry,
  formatTemplate,
  hasCard,
  isFeedLayer,
  type LayerDefinition,
  type LayerFeature,
  type LayerTemplate,
  type MessageCatalogue,
  resolveText,
} from "@mapcairn/core";
import { featureClass, featureGlyphSpec, type GlyphSpec } from "./glyphSpec";
import type { DetailState } from "./useDataLayers";

/** The radius of the glyph on a card's class line, in CSS pixels. */
export const CARD_GLYPH_RADIUS = 6;

/** What {@link featureCardView} reads. */
export interface FeatureCardInput {
  readonly definition: LayerDefinition;
  readonly feature: LayerFeature;
  /** The formatters the layer's card template may name. */
  readonly formatters: FormatterRegistry;
  readonly messages: MessageCatalogue;
  /** The time the card's formatters read, in milliseconds. Asked only when the layer has a card. */
  readonly now: () => number;
  /** The affected area of this feature, when one was asked for. */
  readonly detail: DetailState | null;
  /** Whether the card was opened from a list, which it can go back to. */
  readonly hasChoices: boolean;
}

/** The affected-area button. */
export interface DetailButtonView {
  readonly label: string;
  /** The area is loading. */
  readonly busy: boolean;
  /** The area is on the map, so the button hides it. */
  readonly shown: boolean;
}

/**
 * Everything a feature card says, looked up and filled, as plain data: the
 * element that draws the card holds no copy and calls no catalogue.
 */
export interface FeatureCardView {
  readonly title: string;
  readonly layerName: string;
  /** The words for the feature's class with the glyph the map draws for it; none for a feature found by a tap, which has no style. */
  readonly classLine: {
    readonly glyph: GlyphSpec;
    readonly text: string;
  } | null;
  readonly lines: readonly string[];
  /**
   * The provider's link. The address is the field's text as it came, or empty,
   * and the element checks it where it writes the link (`safeLink`).
   */
  readonly link: {
    readonly address: string;
    readonly label: string;
    readonly opensInNewTab: string;
  } | null;
  readonly disclaimer: string | null;
  readonly close: string;
  /** The label of the way back to the list, or null when the card was not opened from one. */
  readonly back: string | null;
  readonly showOnMap: string;
  readonly detail: DetailButtonView | null;
  /** What the affected area costs, or that it failed; null while it is shown. */
  readonly note: string | null;
}

/** The label of the affected-area button: `idle` until the area is shown or has failed to load. */
function detailButtonLabel(
  messages: MessageCatalogue,
  status: DetailState["status"] | undefined,
  idle: string,
): string {
  if (status === "shown") {
    return messages.t("layers.card.hideArea", {});
  }
  return status === "error" ? messages.t("layers.tryAgain", {}) : idle;
}

/**
 * The card for one feature, from its definition's card template (a feed's own,
 * or the `identify` card of a tile layer). Null for a layer whose features
 * have no card.
 */
export function featureCardView({
  definition,
  feature,
  formatters,
  messages,
  now,
  detail,
  hasChoices,
}: FeatureCardInput): FeatureCardView | null {
  if (!hasCard(definition)) {
    return null;
  }
  const card = cardOf(definition);
  const feed = isFeedLayer(definition) ? definition : null;
  const detailSource = feed?.detail;
  const context = { now: now(), catalogue: messages };
  const fill = (template: LayerTemplate) =>
    formatTemplate(template, feature.fields, formatters, context);
  const linkValue = card.link ? feature.fields[card.link.field] : undefined;
  return {
    title: fill(card.title) ?? resolveText(messages, definition.name),
    layerName: resolveText(messages, definition.name),
    classLine: feed
      ? {
          glyph: featureGlyphSpec(feed, feature.fields, messages, {
            radius: CARD_GLYPH_RADIUS,
          }),
          text: featureClass(feed, feature.fields, messages),
        }
      : null,
    lines: card.lines
      .map(fill)
      .filter((line): line is string => line !== null && line.trim() !== ""),
    link: card.link
      ? {
          address: typeof linkValue === "string" ? linkValue : "",
          label: resolveText(messages, card.link.label),
          opensInNewTab: messages.t("layers.card.opensInNewTab", {}),
        }
      : null,
    disclaimer: definition.disclaimer
      ? resolveText(messages, definition.disclaimer)
      : null,
    close: messages.t("layers.card.close", {}),
    back: hasChoices ? messages.t("layers.card.back", {}) : null,
    showOnMap: messages.t("layers.card.showOnMap", {}),
    detail: detailSource
      ? {
          label: detailButtonLabel(
            messages,
            detail?.status,
            resolveText(messages, detailSource.label),
          ),
          busy: detail?.status === "loading",
          shown: detail?.status === "shown",
        }
      : null,
    note: noteFor(messages, feed?.detail, detail?.status),
  };
}

function noteFor(
  messages: MessageCatalogue,
  detailSource: DetailSource | undefined,
  status: DetailState["status"] | undefined,
): string | null {
  if (!detailSource || status === "shown") {
    return null;
  }
  return status === "error"
    ? messages.t("layers.card.areaFailed", {})
    : messages.t("layers.usesCost", {
        cost: resolveText(messages, detailSource.dataCost),
      });
}
