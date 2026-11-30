// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import {
  announceShowingFeature,
  type Bounds,
  boundsAroundPoint,
  cardOf,
  createFormatterRegistry,
  type DefinitionText,
  type FormatterRegistry,
  formatTemplate,
  hasCard,
  type LayerFeature,
} from "@mapcairn/core";
import {
  type Ref,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import { useChromeLayout } from "../chrome/layoutContext";
import { useLatestRef } from "../hooks/useLatestRef";
import { useReadingDirection } from "../hooks/useReadingDirection";
import { MapContext } from "../host";
import {
  type HeadingLevel,
  nextHeadingLevel,
  Section,
  Subheading,
} from "../panels/Section";
import { useMessages, usePreferences, useResolveText } from "../services";
import { useAnnounce } from "../ui/LiveRegion";
import { answersTap } from "./answersTap";
import { CatalogueStatus } from "./CatalogueStatus";
import { hidesSection } from "./catalogueView";
import { FeatureCard } from "./FeatureCard";
import { FeatureChoices } from "./FeatureChoices";
import { LayerItem } from "./LayerItem";
import * as styles from "./Layers.css";
import { featureBounds, featurePosition } from "./mapFeatures";
import { coveredPadding, fitPadding, revealOffset } from "./reveal";
import { TurnOffAll, TurnOffGroup } from "./TurnOffActions";
import {
  type DataLayerState,
  type DataLayers,
  MAX_IDENTIFY_LAYERS,
} from "./useDataLayers";

/**
 * The closest "Show on map" zooms out to: far enough to see the region.
 *
 * @internal
 */
export const SHOW_ON_MAP_MIN_ZOOM = 5;

/** Half the side, in metres, of the box "Show on map" fits around a point. Small enough that the fit always ends at the zoom cap. */
const SHOW_ON_MAP_RADIUS_METRES = 50;

/** Whether a box has any width or height, so a single point is not fitted as a shape. */
function hasExtent(bounds: Bounds): boolean {
  return bounds.east > bounds.west || bounds.north > bounds.south;
}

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

/** Sets a ref of either kind, an object or a callback. */
function setRef<T>(ref: Ref<T> | undefined, value: T | null): void {
  if (typeof ref === "function") {
    ref(value);
  } else if (ref) {
    ref.current = value;
  }
}

/** The ids of the layers that are on. */
function enabledIds(layers: readonly DataLayerState[]): string[] {
  return layers
    .filter((layer) => layer.enabled)
    .map((layer) => layer.definition.id);
}

/** How many layers answer a tap, to compare with the cap on one tap. */
function identifiableOn(layers: readonly DataLayerState[]): number {
  return layers.filter(answersTap).length;
}

/** One heading of the Layers section: the words shown, a key for its element, and the layers under it. */
interface LayerGroup {
  readonly heading: string;
  /** The id of the group's first layer: it does not change with the language or when a later layer joins, so the group's element is kept. */
  readonly key: string;
  readonly items: readonly DataLayerState[];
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
): LayerGroup[] {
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
 * The key of the group whose layers the turn-off Undo would bring back, or
 * undefined for none (or for the action that covered every layer). The
 * first group, in order, that holds any of the offer's layers, so the row
 * stays put when a layer joins the group or the language merges or splits
 * headings.
 */
function groupHoldingUndo(
  groups: readonly LayerGroup[],
  turnedOff: DataLayers["turnedOff"],
): string | undefined {
  if (turnedOff === null || turnedOff.group === null) {
    return undefined;
  }
  const offered = new Set(turnedOff.ids);
  return groups.find(({ items }) =>
    items.some((layer) => offered.has(layer.definition.id)),
  )?.key;
}

/**
 * The Layers section of the sheet and side panel, drawn entirely from the
 * layer definitions: a switch per layer with its data cost, and while a layer
 * is on, its status, controls, legend, disclaimer and the list of what
 * loaded. The open feature's card sits at the top. When the catalogue is
 * loading, has failed, is empty or skipped definitions, it says so (see
 * `CatalogueStatus`). Renders nothing for a host whose layers were there from
 * the start and are none.
 *
 * @remarks A tap on the map asks for the card to take focus
 *   (`layers.focusPending`); the focus moves after the sheet's own focus
 *   effects, so the card heading wins over the section heading.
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
  const { t } = messages;
  const resolve = useResolveText();
  const groups = byGroup(layers.layers, resolve);
  const undoGroupKey = groupHoldingUndo(groups, layers.turnedOff);
  // Read optionally, so the section also renders outside a map (a test, a guide).
  const adapter = useContext(MapContext)?.adapter ?? null;
  const announce = useAnnounce();
  const cardHeading = useRef<HTMLHeadingElement>(null);
  const { focusPending, consumeFocus } = layers;
  const { reducedMotion } = usePreferences();
  const reducedMotionRef = useLatestRef(reducedMotion);
  const { layout, viewport, panelEdge, mapKeyClearance } = useChromeLayout();
  const direction = useReadingDirection();
  const [cardRequest, setCardRequest] = useState(0);
  const { selected, choices } = layers;
  const choicesHeading = useRef<HTMLHeadingElement>(null);
  // The host's heading ref and this section's own, so focus can return to the
  // heading when Try again has recovered.
  const sectionHeading = useRef<HTMLHeadingElement | null>(null);
  const setHeading = useCallback(
    (element: HTMLHeadingElement | null) => {
      sectionHeading.current = element;
      setRef(headingRef, element);
    },
    [headingRef],
  );
  const focusHeading = useCallback(
    () => sectionHeading.current?.focus({ preventScroll: true }),
    [],
  );

  // A tap on the map selected a point and opened its card: the card takes
  // focus, and the sheet or side panel that opened for it must not hide the
  // point (one that shows stays where it is). The side panel publishes its
  // edge after it opens, so wait for that. Acted on once: the section is
  // unmounted when the sheet closes, and reopening must not repeat this.
  useEffect(() => {
    if (
      !focusPending ||
      (!selected && !choices) ||
      (layout === "panel" && panelEdge === null)
    ) {
      return;
    }
    consumeFocus();
    // After the sheet's effects, which focus and smoothly scroll to the
    // section heading. The card sits just below it; an instant scroll here
    // would cut the sheet's smooth one short. The card wins over the list it
    // was opened from.
    queueMicrotask(() => {
      const heading = (selected ? cardHeading : choicesHeading).current;
      heading?.focus({ preventScroll: true });
      heading?.scrollIntoView?.({
        block: "start",
        behavior: reducedMotionRef.current ? "auto" : "smooth",
      });
    });
    const position =
      adapter && selected ? featurePosition(selected.feature) : null;
    const offset =
      adapter && position
        ? revealOffset(adapter.project(position), {
            layout,
            viewport,
            panelEdge,
            direction,
          })
        : null;
    if (adapter && offset) {
      adapter.panBy(offset.dx, offset.dy);
    }
  }, [
    adapter,
    selected,
    choices,
    focusPending,
    consumeFocus,
    layout,
    viewport,
    panelEdge,
    direction,
    reducedMotionRef,
  ]);

  // "Show on map" lowers the sheet to a detent that shows the map as well as
  // the card, but the card sits above wherever the list was scrolled to.
  useEffect(() => {
    if (cardRequest === 0) {
      return;
    }
    cardHeading.current?.scrollIntoView?.({
      block: "start",
      behavior: reducedMotionRef.current ? "auto" : "smooth",
    });
  }, [cardRequest, reducedMotionRef]);

  if (hidesSection(layers.catalogue, layers.layers.length)) {
    return null;
  }

  const show = (layerId: string, feature: LayerFeature) => {
    const position = featurePosition(feature);
    const bounds = featureBounds(feature);
    layers.select(layerId, feature.id);
    if (adapter && bounds && hasExtent(bounds)) {
      // A polygon or line is shown whole, clear of the sheet or side panel.
      adapter.fitBounds(bounds, {
        padding: fitPadding({
          layout,
          viewport,
          panelEdge,
          direction,
          mapKeyClearance,
        }),
      });
    } else if (adapter && position) {
      const zoom = Math.max(adapter.getView().zoom, SHOW_ON_MAP_MIN_ZOOM);
      const padding = coveredPadding({
        layout,
        viewport,
        panelEdge,
        direction,
      });
      if (padding) {
        // A fit with padding centres the point in what the sheet leaves free.
        adapter.fitBounds(
          boundsAroundPoint(position, SHOW_ON_MAP_RADIUS_METRES),
          { maxZoom: zoom, padding },
        );
      } else {
        adapter.setView({ center: position, zoom });
      }
    }
    setCardRequest((count) => count + 1);
    const layer = layers.layers.find((item) => item.definition.id === layerId);
    const title =
      layer && hasCard(layer.definition)
        ? formatTemplate(
            cardOf(layer.definition).title,
            feature.fields,
            formatters,
            { now: layers.now(), catalogue: messages },
          )
        : null;
    announce(announceShowingFeature(title ?? t("layers.theFeature", {})), {
      priority: "polite",
    });
    onShowOnMap?.();
  };

  const groupLevel = nextHeadingLevel(headingLevel);
  const shownIntro = intro ?? t("layers.intro", {});
  return (
    <Section
      title={t("layers.title", {})}
      headingLevel={headingLevel}
      headingRef={setHeading}
      aria-busy={layers.catalogue.status === "loading" || undefined}
      data-testid="sheet-section-layers"
    >
      {selected ? (
        <FeatureCard
          layers={layers}
          selected={selected}
          formatters={formatters}
          headingLevel={groupLevel as 3 | 4 | 5 | 6}
          headingRef={cardHeading}
          onShowOnMap={() =>
            show(selected.layer.definition.id, selected.feature)
          }
        />
      ) : null}
      {!selected && choices ? (
        <FeatureChoices
          layers={layers}
          choices={choices}
          formatters={formatters}
          headingLevel={groupLevel as 3 | 4 | 5 | 6}
          headingRef={choicesHeading}
        />
      ) : null}
      {shownIntro ? <p className={styles.intro}>{shownIntro}</p> : null}
      <CatalogueStatus
        catalogue={layers.catalogue}
        layerCount={layers.layers.length}
        onRetry={layers.retryCatalogue}
        onRecovered={focusHeading}
      />
      {showTurnOffAll && layers.layers.length > 0 ? (
        <TurnOffAll layers={layers} ids={enabledIds(layers.layers)} />
      ) : null}
      {identifiableOn(layers.layers) > MAX_IDENTIFY_LAYERS ? (
        <p className={styles.muted} data-testid="layers-identify-cap">
          {messages.plural("layers.identify.cap", {
            count: MAX_IDENTIFY_LAYERS,
          })}
        </p>
      ) : null}
      <div className={styles.groups}>
        {groups.map(({ heading, key, items }) => (
          <div key={key} className={styles.group}>
            <div className={styles.groupHeader}>
              <Subheading level={groupLevel}>{heading}</Subheading>
              {showTurnOffAll ? (
                <TurnOffGroup
                  layers={layers}
                  group={key}
                  heading={heading}
                  ids={enabledIds(items)}
                  holdsUndo={key === undoGroupKey}
                />
              ) : null}
            </div>
            <ul className={styles.layerList}>
              {items.map((layer) => (
                <LayerItem
                  key={layer.definition.id}
                  layer={layer}
                  layers={layers}
                  formatters={formatters}
                  onShow={show}
                />
              ))}
            </ul>
          </div>
        ))}
      </div>
    </Section>
  );
}
