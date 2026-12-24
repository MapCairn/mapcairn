// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import {
  type FormatterRegistry,
  heatmapOpacity,
  isFeedLayer,
  isHeatmapLayer,
  isShapeStyle,
  isVectorTileLayer,
  type LayerDefinition,
  type LayerFeature,
  type MapAdapter,
  type MessageCatalog,
  tileUrl,
} from "@mapcairn/core";
import { BAND_RANKS, bandRank, topOfBand } from "./layerStack";
import type { DataLayerState, DetailState } from "./layerTypes";
import {
  paletteColor,
  toMapFeatures,
  toMapHeatmap,
  toMapVector,
  toStyledShapes,
  toVectorHeatmaps,
} from "./mapFeatures";

/**
 * The map id of the affected area. Definition ids cannot contain a colon,
 * so it never meets a layer's own id.
 */
export const DETAIL_LAYER_ID = ":detail";

/**
 * What was last handed to the adapter under one map id, to skip redrawing it
 * unchanged. A layer is also drawn again when its definition is another
 * object, so a refreshed list that replaces a definition redraws it even when
 * its URL, controls and features are the same. `partitionDefinitions` keeps
 * the old object for a definition that did not change, so a refresh that
 * changes nothing redraws nothing.
 */
export interface Drawn {
  /** The definition the layer was drawn from, compared by identity. */
  readonly definition?: LayerDefinition;
  readonly features?: readonly LayerFeature[];
  readonly tiles?: string;
  /** The opacity the adapter was last asked to draw the layer at, 1 when it was never asked. */
  readonly opacity?: number;
  /** The page's refresh count of a tile or vector tile layer when it was last handed over. */
  readonly refreshes?: number;
  /** The control values a heatmap or vector layer was drawn with. */
  readonly controls?: DataLayerState["controls"];
  /**
   * The catalog a polygon or line layer's labels were written with, compared
   * by identity: a figure in a label is written for the language, so another
   * catalog draws them again.
   */
  readonly catalog?: MessageCatalog;
}

/** Everything drawn, by map id: what a draw pass returns and the next one compares with. */
export type DrawnLayers = ReadonlyMap<string, Drawn>;

/** What a draw pass needs besides the layers: the time, and what words and figures in labels are written with. */
export interface DrawContext {
  /** The clock, read once for each layer drawn, in milliseconds. */
  readonly now: () => number;
  /** The formatters label templates may name. */
  readonly formatters: FormatterRegistry;
  /** The message catalog, for the figures in a polygon or line layer's labels. */
  readonly catalog: MessageCatalog;
  /** How many times the page has refreshed each layer: a tile layer with a higher count than it was drawn for has its tiles requested again. */
  readonly refreshes: Readonly<Record<string, number>>;
}

/**
 * Asks the adapter to request again the tiles of the layer drawn under `id`
 * when the page has refreshed it since it was last handed over, or, for a
 * layer drawn for the first time, at all (a refresh made while it was off
 * has to reach the browser's copies when it is turned on). An adapter without
 * `refreshLayer` redraws nothing.
 */
function refreshTiles(
  adapter: MapAdapter,
  id: string,
  before: Drawn | undefined,
  refreshes: number,
): void {
  if ((before?.refreshes ?? 0) !== refreshes) {
    adapter.refreshLayer(id);
  }
}

/**
 * The map id of one heatmap source layer of a vector tile definition. Ids
 * with a colon never meet a layer's own id.
 */
function heatmapId(layerId: string, index: number): string {
  return `${layerId}${HEATMAP_MARK}${index}`;
}

const HEATMAP_MARK = ":heatmap:";

/** The id of the layer that something on the map draws, for a heatmap of a vector tile layer or the layer itself. */
export function drawnLayerId(mapId: string): string {
  return mapId.split(HEATMAP_MARK)[0] as string;
}

function opacityOf(layer: DataLayerState): number {
  const control = layer.definition.controls.find((c) => c.kind === "opacity");
  const value = control ? Number(layer.controls[control.id]) : 1;
  return Number.isFinite(value) ? value : 1;
}

/**
 * Asks the adapter to draw the layer under `id` at `opacity` when that is not
 * what it was last given. The adapter draws a layer opaque until told, and
 * forgets what it was told when the layer is removed, so a layer drawn for the
 * first time needs asking only when it is not opaque. An adapter without
 * `setLayerOpacity` draws every layer opaque.
 */
function fade(
  adapter: MapAdapter,
  id: string,
  before: Drawn | undefined,
  opacity: number,
): number {
  if ((before?.opacity ?? 1) !== opacity) {
    adapter.setLayerOpacity(id, opacity);
  }
  return opacity;
}

/**
 * Hands one enabled layer to the adapter, unless it is unchanged. Returns
 * what is drawn, by map id: one id for most layers, and one more for each
 * heatmap source layer of a vector tile layer.
 */
function draw(
  adapter: MapAdapter,
  layer: DataLayerState,
  previous: DrawnLayers,
  { now: clock, formatters, catalog, refreshes: refreshed }: DrawContext,
): [string, Drawn][] {
  const { definition } = layer;
  const now = clock();
  const refreshes = refreshed[definition.id] ?? 0;
  const own = previous.get(definition.id);
  const replaced = own?.definition !== definition;
  if (isHeatmapLayer(definition)) {
    if (layer.features.length === 0) {
      return [];
    }
    if (
      replaced ||
      own.features !== layer.features ||
      own.controls !== layer.controls
    ) {
      adapter.setHeatmapLayer(
        definition.id,
        toMapHeatmap(definition, layer.features, layer.controls),
      );
    }
    const opacity = fade(
      adapter,
      definition.id,
      own,
      heatmapOpacity(definition, layer.controls),
    );
    return [
      [
        definition.id,
        {
          definition,
          features: layer.features,
          controls: layer.controls,
          opacity,
        },
      ],
    ];
  }
  if (isVectorTileLayer(definition)) {
    if (replaced || own.controls !== layer.controls) {
      adapter.setVectorLayer(
        definition.id,
        toMapVector(definition, layer.controls, now),
      );
    }
    refreshTiles(adapter, definition.id, own, refreshes);
    const opacity = fade(adapter, definition.id, own, opacityOf(layer));
    const heatmapAlpha = heatmapOpacity(definition, layer.controls);
    const heatmaps = toVectorHeatmaps(definition, layer.controls, now);
    let index = 0;
    const drawnHeatmaps = definition.sourceLayers.flatMap(
      (sourceLayer, position): [string, Drawn][] => {
        if (!("heatmap" in sourceLayer)) {
          return [];
        }
        const id = heatmapId(definition.id, position);
        const heatmap = heatmaps[index];
        index += 1;
        const before = previous.get(id);
        if (
          heatmap &&
          (before?.definition !== definition ||
            before.controls !== layer.controls)
        ) {
          adapter.setHeatmapLayer(id, heatmap);
        }
        refreshTiles(adapter, id, before, refreshes);
        return [
          [
            id,
            {
              definition,
              controls: layer.controls,
              refreshes,
              opacity: fade(adapter, id, before, heatmapAlpha),
            },
          ],
        ];
      },
    );
    return [
      [
        definition.id,
        { definition, controls: layer.controls, refreshes, opacity },
      ],
      ...drawnHeatmaps,
    ];
  }
  if (isFeedLayer(definition)) {
    if (layer.features.length === 0) {
      return [];
    }
    const { style } = definition;
    // Only a polygon or line layer's labels depend on the language.
    const wrongLanguage = isShapeStyle(style) && own?.catalog !== catalog;
    if (replaced || own.features !== layer.features || wrongLanguage) {
      if (isShapeStyle(style)) {
        adapter.setStyledShapes(
          definition.id,
          toStyledShapes(
            { ...definition, style },
            layer.features,
            formatters,
            now,
            catalog,
          ),
        );
      } else {
        adapter.setFeatureLayer(
          definition.id,
          toMapFeatures(style, layer.features),
        );
      }
    }
    const opacity = fade(adapter, definition.id, own, opacityOf(layer));
    return [
      [
        definition.id,
        {
          definition,
          features: layer.features,
          opacity,
          ...(isShapeStyle(style) ? { catalog } : {}),
        },
      ],
    ];
  }
  const tiles = tileUrl(definition, layer.controls, now);
  if (replaced || own.tiles !== tiles) {
    adapter.setTileLayer(definition.id, {
      tiles,
      tileSize: definition.source.tileSize,
      maxZoom: definition.source.maxZoom,
      bounds: definition.source.bounds,
    });
  }
  refreshTiles(adapter, definition.id, own, refreshes);
  const opacity = fade(adapter, definition.id, own, opacityOf(layer));
  return [[definition.id, { definition, tiles, opacity, refreshes }]];
}

/**
 * Brings the adapter in step with the layers: draws each enabled layer that
 * changed since `previous`, removes what is no longer drawn, draws or removes
 * the affected area, and sets the stacking order when it is not the one the
 * adapter has. `states` come in the order they are stacked, bottom first
 * (`inStackOrder`). Returns what is drawn now, in that order, which the next
 * pass takes as `previous`. Nothing here names a layer: each is drawn from its
 * definition.
 */
export function drawLayers(
  adapter: MapAdapter,
  states: readonly DataLayerState[],
  detail: DetailState | null,
  previous: DrawnLayers,
  context: DrawContext,
): Map<string, Drawn> {
  const entries: [string, Drawn][] = [];
  const ranks: number[] = [];
  for (const layer of states) {
    if (!layer.enabled) {
      continue;
    }
    for (const entry of draw(adapter, layer, previous, context)) {
      entries.push(entry);
      ranks.push(bandRank(layer.definition));
    }
  }
  const next = new Map(entries);
  for (const id of previous.keys()) {
    if (!next.has(id) && id !== DETAIL_LAYER_ID) {
      adapter.removeLayer(id);
    }
  }
  const area = drawDetail(adapter, states, detail, previous);
  if (area) {
    entries.splice(topOfBand(ranks, BAND_RANKS.detail), 0, area);
  }
  const stacked = new Map(entries);
  if (!sameOrder([...previous.keys()], [...stacked.keys()])) {
    adapter.setLayerOrder([...stacked.keys()]);
  }
  return stacked;
}

function sameOrder(a: readonly string[], b: readonly string[]): boolean {
  return a.length === b.length && a.every((id, index) => id === b[index]);
}

/**
 * Draws the affected area when it is shown for a layer that has a detail
 * source, unless it is unchanged, and returns it for the caller to place in
 * the stack; removes it otherwise, if it was drawn, and returns nothing.
 */
function drawDetail(
  adapter: MapAdapter,
  states: readonly DataLayerState[],
  detail: DetailState | null,
  previous: DrawnLayers,
): [string, Drawn] | undefined {
  const detailLayer = states.find(
    (layer) => layer.definition.id === detail?.layerId,
  )?.definition;
  if (
    detail?.status !== "shown" ||
    !detailLayer ||
    !isFeedLayer(detailLayer) ||
    !detailLayer.detail
  ) {
    if (previous.has(DETAIL_LAYER_ID)) {
      adapter.removeLayer(DETAIL_LAYER_ID);
    }
    return undefined;
  }
  const own = previous.get(DETAIL_LAYER_ID);
  if (own?.features !== detail.shapes || own.definition !== detailLayer) {
    adapter.setShapeLayer(DETAIL_LAYER_ID, {
      geometries: detail.shapes.map((shape) => shape.geometry),
      color: paletteColor(detailLayer.detail.color),
    });
  }
  return [
    DETAIL_LAYER_ID,
    { definition: detailLayer, features: detail.shapes },
  ];
}

/** Removes everything a draw pass left on the map, for when the layers go away. */
export function clearDrawn(adapter: MapAdapter, drawn: DrawnLayers): void {
  for (const id of drawn.keys()) {
    adapter.removeLayer(id);
  }
}
