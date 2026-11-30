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
import type { FeatureChoicesElement } from "./FeatureChoicesElement";
import { featureChoicesView } from "./featureChoicesView";
import type { DataLayers, SelectedFeature } from "./useDataLayers";

/** Props for {@link FeatureChoices}. */
export interface FeatureChoicesProps {
  readonly layers: DataLayers;
  /** The features found together, topmost first. */
  readonly choices: readonly SelectedFeature[];
  readonly formatters: FormatterRegistry;
  readonly headingLevel: CardHeadingLevel;
  readonly headingRef?: Ref<HTMLHeadingElement>;
}

/**
 * The list a tap (or the keyboard route) opens when it finds several
 * features together: each row names a feature and its layer, and opens that
 * feature's card, which offers a way back here. Rows are plain buttons in a
 * list, so the same list is reachable with the keyboard and a screen reader.
 * A row for a feature found by a tap on a tile layer has no glyph, since it
 * has no style to draw one from.
 *
 * @remarks Drawn by a private element (`FeatureChoicesElement`). This part
 *   looks up every word (`featureChoicesView`) and hands the element the view
 *   and what to do with a choice. The view is rebuilt only when what it reads
 *   changes, so a commit that changes none of it draws nothing.
 */
export function FeatureChoices({
  layers,
  choices,
  formatters,
  headingLevel,
  headingRef,
}: FeatureChoicesProps) {
  const headingId = useId();
  const messages = useMessages();
  const elements = useLoadedPrivateElements();
  const element = useRef<FeatureChoicesElement>(null);
  const { now } = layers;
  const view = useMemo(
    () => featureChoicesView({ choices, formatters, messages, now: now() }),
    [choices, formatters, messages, now],
  );
  useSectionHeadingRef(headingRef, element, elements.status, headingLevel);

  if (elements.status !== "ready") {
    return null;
  }
  return (
    <PrivatePart<FeatureChoicesElement>
      tag={elements.value.featureChoices}
      className={elementHost}
      elementRef={element}
      configure={(list) => {
        list.headingId = headingId;
        list.headingLevel = headingLevel;
        list.view = view;
        list.close = () => {
          const [first] = choices;
          if (first) {
            layers.select(first.layer.definition.id, null);
          }
        };
        list.choose = (index) => {
          const chosen = choices[index];
          if (chosen) {
            layers.select(chosen.layer.definition.id, chosen.feature.id, {
              focus: true,
              keepChoices: true,
            });
          }
        };
      }}
    />
  );
}
