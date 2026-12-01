// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import {
  createFormatterRegistry,
  type FormatterRegistry,
} from "@mapcairn/core";
import { type Ref, useContext, useEffect, useId, useRef } from "react";
import { useChromeLayout } from "../chrome/layoutContext";
import { useReadingDirection } from "../hooks/useReadingDirection";
import { MapContext } from "../host";
import { PrivatePart } from "../lit/PrivatePart";
import { useLoadedPrivateElements } from "../lit/usePrivateElements";
import type { HeadingLevel } from "../panels/Section";
import { elementHost } from "../panels/Section/Section.css";
import { useSectionHeadingRef } from "../panels/Section/useSectionHeadingRef";
import { useFileSaver, useMessages, usePreferences } from "../services";
import { useAnnounce } from "../ui/LiveRegion";
import { hidesSection } from "./catalogueView";
import type { LayersSectionElement } from "./LayersSectionElement";
import type { DataLayers } from "./useDataLayers";

const DEFAULT_FORMATTERS = createFormatterRegistry();

/** Props for {@link LayersSection}. */
export interface LayersSectionProps {
  /** The layers state the section lists and changes. */
  readonly layers: DataLayers;
  /** The heading level. Defaults to 3, below the sheet's h2 title. */
  readonly headingLevel?: HeadingLevel;
  /** Receives the heading element, so the sheet can move focus to the section it opens on. */
  readonly headingRef?: Ref<HTMLHeadingElement>;
  /** The formatters card and list templates may name. Defaults to the built-ins. */
  readonly formatters?: FormatterRegistry;
  /**
   * Called after "Show on map" has centred a feature, so the host can make
   * room for the map: the section keeps the feature clear of the sheet at
   * `REVEAL_DETENT`, so the host should bring the sheet to that detent.
   */
  readonly onShowOnMap?: () => void;
  /**
   * Whether the section offers "Turn off all layers", the action for each
   * group and the Undo that follows. Defaults to true; a host that does not
   * want them passes false.
   */
  readonly showTurnOffAll?: boolean;
  /**
   * The line above the layers, in place of the catalogue's `layers.intro` ("Open
   * data from public providers. Nothing is requested until you turn a layer
   * on."), which is not true of every host (one behind a login serves its own
   * data). An empty string leaves the line out.
   */
  readonly intro?: string;
}

/**
 * The Layers section of the sheet and side panel.
 *
 * @remarks The section is drawn by a private element
 *   (`LayersSectionElement`); this part reads the services, the map and the
 *   chrome, and hands the element what it needs. After each commit it has the
 *   element answer a tap on the map, so the card takes focus after the sheet
 *   has focused the section it opened on: React runs this effect before the
 *   sheet's own, and the element moves focus a microtask later. The section is
 *   unmounted when the sheet closes, and the layers state remembers that the
 *   tap was answered.
 */
export function LayersSection({
  layers,
  headingLevel = 3,
  headingRef,
  formatters = DEFAULT_FORMATTERS,
  onShowOnMap,
  showTurnOffAll = true,
  intro,
}: LayersSectionProps) {
  const messages = useMessages();
  // Read optionally, so the section also renders outside a map (a test, a guide).
  const adapter = useContext(MapContext)?.adapter ?? null;
  const announce = useAnnounce();
  const saver = useFileSaver();
  const { reducedMotion, online } = usePreferences();
  const { layout, viewport, panelEdge, mapKeyClearance } = useChromeLayout();
  const direction = useReadingDirection();
  const headingId = useId();
  const elements = useLoadedPrivateElements();
  const element = useRef<LayersSectionElement>(null);
  useSectionHeadingRef(
    headingRef,
    element,
    hidesSection(layers.catalogue, layers.layers.length)
      ? "empty"
      : elements.status,
    headingLevel,
  );
  useEffect(() => {
    element.current?.answerTap();
  });

  if (elements.status !== "ready") {
    return null;
  }
  return (
    <PrivatePart<LayersSectionElement>
      tag={elements.value.layersSection}
      className={elementHost}
      elementRef={element}
      configure={(section) => {
        section.headingId = headingId;
        section.headingLevel = headingLevel;
        section.layers = layers;
        section.messages = messages;
        section.online = online !== false;
        section.formatters = formatters;
        section.geometry = {
          layout,
          viewport,
          panelEdge,
          direction,
          mapKeyClearance,
        };
        section.showTurnOffAll = showTurnOffAll;
        section.intro = intro;
        section.map = adapter;
        section.reducedMotion = reducedMotion;
        section.announce = announce;
        section.saver = saver;
        section.onShowOnMap = onShowOnMap;
      }}
    />
  );
}
