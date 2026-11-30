// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import type { FormatterRegistry } from "@mapcairn/core";
import { type Ref, useId, useMemo, useRef } from "react";
import { PrivatePart } from "../lit/PrivatePart";
import { useLoadedPrivateElements } from "../lit/usePrivateElements";
import { elementHost } from "../panels/Section/Section.css";
import { useSectionHeadingRef } from "../panels/Section/useSectionHeadingRef";
import { useMessages } from "../services";
import type { CardHeadingLevel } from "./cardHeadingTemplate";
import type { FeatureCardElement } from "./FeatureCardElement";
import { featureCardView } from "./featureCardView";
import type { DataLayers, SelectedFeature } from "./useDataLayers";

/** Props for {@link FeatureCard}. */
export interface FeatureCardProps {
  /** The layers state the card reads and acts on, such as showing the affected area. */
  readonly layers: DataLayers;
  /** The feature to show, with its layer. */
  readonly selected: SelectedFeature;
  /** The formatters the layer's card template may name. */
  readonly formatters: FormatterRegistry;
  /** The level of the card's heading, below the heading of the section that holds it. */
  readonly headingLevel: CardHeadingLevel;
  /** Receives the card's heading element. */
  readonly headingRef?: Ref<HTMLHeadingElement>;
  /** Centres the map on the feature. */
  readonly onShowOnMap: () => void;
}

/**
 * The card for one feature, drawn from its definition's card template (a
 * feed's own, or the `identify` card of a tile layer): the title, for a feed
 * layer the words for its colour (with the same glyph as the map), its lines,
 * a link to the provider, the layer's disclaimer, "Show on map" and, for
 * layers with a detail source, "Show affected area" with what it costs. A
 * feature found by a tap has no style, so its card has no glyph or class
 * line. Renders nothing for a layer whose features have no card.
 *
 * @remarks Drawn by a private element (`FeatureCardElement`). This part looks
 *   up every word (`featureCardView`) and hands the element the view and what
 *   to do when a person presses a button. The view is rebuilt only when what it
 *   reads changes, so a commit that changes none of it draws nothing. The time
 *   its formatters read (`layers.now`, which the layers hook keeps the same
 *   function between renders) is the time of the last rebuild: a card left
 *   open shows a `relative` time as of then, where the card before this read
 *   the clock on every render.
 */
export function FeatureCard({
  layers,
  selected,
  formatters,
  headingLevel,
  headingRef,
  onShowOnMap,
}: FeatureCardProps) {
  const headingId = useId();
  const messages = useMessages();
  const elements = useLoadedPrivateElements();
  const element = useRef<FeatureCardElement>(null);
  const { definition } = selected.layer;
  const { feature } = selected;
  const detail =
    layers.detail?.layerId === definition.id &&
    layers.detail.featureId === feature.id
      ? layers.detail
      : null;
  const hasChoices = Boolean(layers.choices);
  const { now } = layers;
  const view = useMemo(
    () =>
      featureCardView({
        definition,
        feature,
        formatters,
        messages,
        now,
        detail,
        hasChoices,
      }),
    [definition, feature, formatters, messages, now, detail, hasChoices],
  );
  useSectionHeadingRef(
    headingRef,
    element,
    view ? elements.status : "empty",
    headingLevel,
  );

  if (view === null || elements.status !== "ready") {
    return null;
  }
  return (
    <PrivatePart<FeatureCardElement>
      tag={elements.value.featureCard}
      className={elementHost}
      elementRef={element}
      configure={(card) => {
        card.headingId = headingId;
        card.headingLevel = headingLevel;
        card.view = view;
        card.close = () => {
          layers.hideDetail();
          layers.select(definition.id, null);
        };
        card.back = () => layers.backToChoices({ focus: true });
        card.showOnMap = onShowOnMap;
        card.toggleDetail = () =>
          view.detail?.shown
            ? layers.hideDetail()
            : layers.showDetail(definition.id, feature.id);
      }}
    />
  );
}
