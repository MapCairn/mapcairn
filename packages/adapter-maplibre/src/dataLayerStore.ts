// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import type {
  MapFeature,
  MapFeatureClick,
  MapFeatureHit,
  MapTileOverlay,
} from "@mapcairn/core";
import type {
  GeoJSONSource,
  LayerSpecification,
  Map as MapLibreMap,
  SourceSpecification,
} from "maplibre-gl";
import {
  basemapFont,
  type DataLayer,
  type DrawPlan,
  dataLayerEngineIds,
  planDataLayer,
  tileTemplateOf,
} from "./dataLayerPlan";
import type { DataLayerTileRequests } from "./dataLayerTileRequests";
import { opacityPaint } from "./layerOpacity";
import {
  MARKER_PIXEL_RATIO,
  markerImage,
  markerImageName,
} from "./markerImages";
import {
  PATTERN_NAMES,
  PATTERN_PIXEL_RATIO,
  patternImage,
  patternImageName,
} from "./patternImages";
import type { EngineLayer } from "./shapeLayers";

/**
 * What a tile data layer has told the ui about its tiles so far: nothing, that
 * it is slow (`tileLayerSlow`), or that none came (`tileLayerUnavailable`),
 * which follows slow when the tile that held the layer up is answered with a
 * failure.
 */
export type TileLayerReport = "none" | "slow" | "unavailable";

/**
 * The hook through which the adapter's tile traffic follows the tile layers
 * the store draws and erases. The store tells it when a tile source is drawn
 * or erased and keeps nothing of what it counts.
 */
export interface TileSourceRegistry {
  /**
   * What a tile layer about to be drawn again for `tiles` starts out as having
   * reported. Asked before the layer is erased, which drops what it knew.
   */
  carriedReport(source: string, tiles: string): TileLayerReport;
  /** A tile layer was drawn, with the report it carries; its tiles are counted from here. */
  register(
    source: string,
    layerId: string,
    tiles: string,
    report: TileLayerReport,
  ): void;
  /** A tile layer's source was erased, or drawn over; it is no longer counted. */
  release(source: string): void;
}

/** What the store tells the failure detection about the vector sources it draws. */
export interface VectorSourceRegistry {
  register(source: string, layerId: string, tiles: string): void;
  /** A vector source was erased, or drawn over; it is no longer watched. */
  release(source: string): void;
}

/** What the store needs from the adapter that owns the map and the style's lifecycle. */
export interface DataLayerStoreHost {
  /** The map, when its style can take sources and layers; otherwise undefined. */
  readyMap(): MapLibreMap | undefined;
  /** A layer was set, drawn again or removed, so a picture taken of the map earlier may be out of date. */
  changed(): void;
  /** Follows the tile layers that are drawn. */
  readonly tileSources: TileSourceRegistry;
  /** Follows the vector tile layers that are drawn, for tiles in the wrong encoding. */
  readonly vectorSources: VectorSourceRegistry;
  /** Keeps the tile requests of the drawn layers apart from the basemap's. */
  readonly tileRequests: DataLayerTileRequests;
}

/** How far from a tap, in CSS pixels, a point still counts as tapped (a fingertip). */
const TAP_TOLERANCE_PX = 16;

/**
 * What the engine holds for one data layer: its source and style layers
 * (bottom first), and which of them a tap can land on. Kept so a layer is
 * erased and stacked without searching the style.
 */
interface DrawnEngineLayers {
  readonly source: string;
  /** Whether new data can replace the old in place depends on it. */
  readonly sourceType: unknown;
  readonly layers: string[];
  /** The style layers as planned, which opacity is applied on top of. */
  readonly planned: readonly EngineLayer[];
  readonly points: readonly string[];
  readonly lines: readonly string[];
  readonly polygons: readonly string[];
}

/** Keeps only JSON primitives, so no engine object or geometry leaves the adapter. */
export function toPropertyBag(properties: unknown): Record<string, unknown> {
  const bag: Record<string, unknown> = {};
  if (typeof properties !== "object" || properties === null) {
    return bag;
  }
  for (const [key, value] of Object.entries(properties)) {
    if (
      value === null ||
      typeof value === "string" ||
      typeof value === "number" ||
      typeof value === "boolean"
    ) {
      bag[key] = value;
    }
  }
  return bag;
}

/** Whether a layer's source is tiles the engine requests: a tile layer, a vector tile layer or a heatmap of vector tiles. */
function requestsTiles(layer: DataLayer): boolean {
  return (
    layer.kind === "tiles" ||
    layer.kind === "vector" ||
    (layer.kind === "heatmap" && layer.heatmap.source.kind === "vector")
  );
}

function sameBounds(
  a: MapTileOverlay["bounds"],
  b: MapTileOverlay["bounds"],
): boolean {
  if (!(a && b)) {
    return a === b;
  }
  return a.every((value, index) => value === b[index]);
}

function sameTiles(a: MapTileOverlay, b: MapTileOverlay): boolean {
  return (
    a.tiles === b.tiles &&
    a.tileSize === b.tileSize &&
    a.maxZoom === b.maxZoom &&
    sameBounds(a.bounds, b.bounds)
  );
}

/** The indexes of a longest strictly increasing run of `values`. */
function longestIncreasingRun(values: readonly number[]): Set<number> {
  const endingAt: number[][] = [];
  values.forEach((value, index) => {
    let run: number[] = [];
    for (let before = 0; before < index; before++) {
      const shorter = endingAt[before] as number[];
      if ((values[before] as number) < value && shorter.length > run.length) {
        run = shorter;
      }
    }
    endingAt[index] = [...run, index];
  });
  return new Set(
    endingAt.reduce((best, run) => (run.length > best.length ? run : best), []),
  );
}

/**
 * The data layers the ui has set, and what the engine holds for each. It
 * draws, erases, stacks and redraws them, and answers which are under a tap.
 * The adapter owns the map and when its style is ready: the store draws only
 * on the map the host hands it, and keeps the layers it was given until they
 * are removed, so a new style gets them from {@link DataLayerStore.restore}.
 */
export class DataLayerStore {
  private readonly layers = new Map<string, DataLayer>();
  private readonly drawn = new Map<string, DrawnEngineLayers>();
  /** The opacity set for each layer id, kept until the layer is removed. */
  private readonly opacities = new Map<string, number>();
  /** The tile and vector tile layers whose tiles the browser is asked to revalidate, because the page refreshed them. */
  private readonly revalidating = new Set<string>();
  /** The ids `setOrder` last named, bottom first; the layers it does not name sit above them. */
  private stack: readonly string[] = [];
  private labelFontCache: readonly string[] | null | undefined;

  constructor(private readonly host: DataLayerStoreHost) {}

  /** Keeps a layer and draws it afresh when the style is ready. */
  set(id: string, layer: DataLayer): void {
    if (!requestsTiles(layer)) {
      this.revalidating.delete(id);
    }
    this.host.changed();
    this.layers.set(id, layer);
    const map = this.host.readyMap();
    if (map) {
      this.draw(map, id);
    }
  }

  /**
   * Keeps a tile layer and draws it afresh when the style is ready, unless it
   * is the overlay already drawn: then no tile is requested again, and the
   * host is not told, because the layer set a queued picture shows is the same.
   */
  setTiles(id: string, overlay: MapTileOverlay): void {
    const previous = this.layers.get(id);
    this.layers.set(id, { kind: "tiles", overlay });
    const map = this.host.readyMap();
    const tilesId = dataLayerEngineIds(id).tiles;
    if (
      map &&
      previous?.kind === "tiles" &&
      sameTiles(previous.overlay, overlay) &&
      map.getLayer(tilesId)
    ) {
      return;
    }
    this.host.changed();
    if (map) {
      this.draw(map, id);
    }
  }

  /**
   * Makes the layer under `id` see-through, now if it is drawn and each time
   * it is drawn after, until it is removed. It changes paint only: no tile is
   * requested again, and the host is not told, because an export reads the
   * paint from the style it copies.
   */
  setOpacity(id: string, opacity: number): void {
    this.opacities.set(id, opacity);
    const map = this.host.readyMap();
    if (map) {
      this.applyOpacity(map, id);
    }
  }

  /**
   * Draws a tile or vector tile layer again, so the engine drops its tiles
   * and requests them afresh, and from then on asks the browser to revalidate
   * the layer's tiles (the layer is only the host's to say changed on the
   * server, so a cached copy cannot be trusted). The mark outlives a style
   * swap and lasts until the layer is removed. A layer of another kind, or one
   * that is not held, is ignored; before the style is ready the layer is
   * only marked, and is drawn that way.
   */
  refresh(id: string): void {
    const layer = this.layers.get(id);
    if (!layer || !requestsTiles(layer)) {
      return;
    }
    this.revalidating.add(id);
    const map = this.host.readyMap();
    if (map) {
      this.host.changed();
      this.draw(map, id);
    }
  }

  /**
   * Keeps the order the layers are drawn in, bottom first, and stacks the
   * engine layers that way when the style is ready; the same list again does
   * nothing. An id the store does not hold is kept and ignored until a layer
   * is set under it, and a layer the list does not name sits above the named
   * ones, in the order it was first set.
   */
  setOrder(ids: readonly string[]): void {
    if (
      ids.length === this.stack.length &&
      ids.every((id, index) => id === this.stack[index])
    ) {
      return;
    }
    this.stack = [...ids];
    this.host.changed();
    const map = this.host.readyMap();
    if (map) {
      this.order(map);
    }
  }

  /** Forgets a layer and erases what the engine holds for it; an id that is not held is ignored. */
  remove(id: string): void {
    this.revalidating.delete(id);
    this.opacities.delete(id);
    if (!this.layers.delete(id)) {
      return;
    }
    this.host.changed();
    const map = this.host.readyMap();
    if (map) {
      this.erase(map, id);
    }
  }

  /**
   * Draws every kept layer again, in stack order. Each goes under the lowest
   * layer already drawn above it, so a new style, which starts with none,
   * needs no ordering pass. A layer removed while the style was swapping is
   * erased here, which releases what the store and the tile traffic still
   * hold for it.
   */
  restore(map: MapLibreMap): void {
    for (const id of [...this.drawn.keys()]) {
      if (!this.layers.has(id)) {
        this.erase(map, id);
      }
    }
    for (const id of this.stacked()) {
      this.drawAgain(map, id);
    }
  }

  /** Draws one kept layer again; one the engine refuses is logged and does not stop the others. */
  private drawAgain(map: MapLibreMap, id: string): void {
    try {
      this.draw(map, id);
    } catch (error) {
      console.error(`Data layer "${id}" could not be drawn again`, error);
    }
  }

  /** Forgets the label font read from the style that went, so the next draw reads the new style's. */
  styleChanged(): void {
    this.labelFontCache = undefined;
  }

  /**
   * Every tappable feature under a pixel, topmost first and once each: points
   * and lines within a fingertip, polygons exactly, ordered by the stack of
   * the layers they belong to and, within one layer, points, then lines, then
   * polygons. A vector tile repeats a feature in each tile it crosses, so the
   * same feature can come back more than once. Empty when the map is not
   * ready to be queried.
   */
  hitsAt(x: number, y: number): MapFeatureHit[] {
    const map = this.host.readyMap();
    if (!map) {
      return [];
    }
    const reach = TAP_TOLERANCE_PX;
    const box: [[number, number], [number, number]] = [
      [x - reach, y - reach],
      [x + reach, y + reach],
    ];
    const hits: MapFeatureHit[] = [];
    const seen = new Set<string>();
    try {
      for (const [kind, geometry] of [
        ["points", box],
        ["lines", box],
        ["polygons", [x, y] as [number, number]],
      ] as const) {
        const layers = this.tappable(map, kind);
        if (layers.length === 0) {
          continue;
        }
        for (const feature of map.queryRenderedFeatures(geometry, { layers })) {
          const properties = toPropertyBag(feature.properties);
          const layerId = properties["mapcairn:layer"];
          const featureId = properties["mapcairn:id"];
          const key = `${String(layerId)}\u0000${String(featureId)}`;
          if (
            typeof layerId === "string" &&
            typeof featureId === "string" &&
            !seen.has(key)
          ) {
            seen.add(key);
            hits.push({ layerId, featureId });
          }
        }
      }
    } catch {
      // Querying can throw while a style is still loading; nothing is tapped then.
      return [];
    }
    const place = new Map(this.stacked().map((id, index) => [id, index]));
    return hits.sort(
      (a, b) => (place.get(b.layerId) ?? -1) - (place.get(a.layerId) ?? -1),
    );
  }

  /** The tap at a pixel, made by the topmost feature under it, or null when there are none. */
  tapAt(x: number, y: number): MapFeatureClick | null {
    const hits = this.hitsAt(x, y);
    const top = hits[0];
    return top
      ? { layerId: top.layerId, featureId: top.featureId, hits }
      : null;
  }

  private erase(map: MapLibreMap, id: string): void {
    const drawn = this.drawn.get(id);
    this.drawn.delete(id);
    if (!drawn) {
      return;
    }
    this.host.tileSources.release(drawn.source);
    this.host.vectorSources.release(drawn.source);
    this.host.tileRequests.release(drawn.source);
    for (const layerId of drawn.layers) {
      if (map.getLayer(layerId)) {
        map.removeLayer(layerId);
      }
    }
    if (map.getSource(drawn.source)) {
      map.removeSource(drawn.source);
    }
  }

  /** The labels' font stack for the loaded style, read once per style. */
  private labelFont(map: MapLibreMap): readonly string[] | undefined {
    if (this.labelFontCache === undefined) {
      this.labelFontCache = basemapFont(map) ?? null;
    }
    return this.labelFontCache ?? undefined;
  }

  /** Adds the marker images a features layer needs and the style does not have yet. */
  private ensureMarkerImages(
    map: MapLibreMap,
    features: readonly MapFeature[],
  ): void {
    for (const feature of features) {
      const name = markerImageName(
        feature.shape,
        feature.color,
        feature.radius,
      );
      if (!map.hasImage(name)) {
        map.addImage(
          name,
          markerImage(feature.shape, feature.color, feature.radius),
          { pixelRatio: MARKER_PIXEL_RATIO },
        );
      }
    }
  }

  /** Adds the fill pattern images a style does not have yet; a style swap drops them. */
  private ensurePatternImages(map: MapLibreMap): void {
    for (const pattern of PATTERN_NAMES) {
      const name = patternImageName(pattern);
      if (!map.hasImage(name)) {
        map.addImage(name, patternImage(pattern), {
          pixelRatio: PATTERN_PIXEL_RATIO,
        });
      }
    }
  }

  /** Adds the images a layer's engine layers draw with, which the style may not have yet. */
  private ensureImages(
    map: MapLibreMap,
    layer: DataLayer,
    plan: DrawPlan,
  ): void {
    if (layer.kind === "features") {
      this.ensureMarkerImages(map, layer.features);
    }
    if (
      plan.layers.some((engineLayer) => engineLayer.id.endsWith("-pattern"))
    ) {
      this.ensurePatternImages(map);
    }
  }

  /**
   * Replaces the data of a drawn GeoJSON layer through `setData`, which keeps
   * its style layers, stacking and opacity, when only the data differs.
   * Returns false, having done nothing, otherwise.
   * @remarks Only the planned style layers and the source type are compared
   *   with what is drawn, so a future GeoJSON source option (clustering, a
   *   tolerance) must be compared here too, or it would be ignored on a re-set.
   */
  private updateInPlace(map: MapLibreMap, id: string, plan: DrawPlan): boolean {
    const drawn = this.drawn.get(id);
    if (
      !drawn ||
      plan.source.type !== "geojson" ||
      drawn.sourceType !== "geojson" ||
      JSON.stringify(drawn.planned) !== JSON.stringify(plan.layers) ||
      !drawn.layers.every((layerId) => map.getLayer(layerId))
    ) {
      return false;
    }
    const source = map.getSource<GeoJSONSource>(drawn.source);
    if (!source) {
      return false;
    }
    this.ensureImages(map, this.layers.get(id) as DataLayer, plan);
    source
      .setData(plan.source.data as Parameters<GeoJSONSource["setData"]>[0])
      .catch((error: unknown) => {
        console.error(`Data layer "${id}" could not be updated`, error);
      });
    return true;
  }

  /** Draws one data layer afresh from what the store keeps, in its place in the stack. */
  private draw(map: MapLibreMap, id: string): void {
    const layer = this.layers.get(id) as DataLayer;
    const source = dataLayerEngineIds(id).source;
    const plan = planDataLayer(id, layer, () => this.labelFont(map));
    if (this.updateInPlace(map, id, plan)) {
      return;
    }
    const template = tileTemplateOf(plan.source);
    const carried = template
      ? this.host.tileSources.carriedReport(source, template)
      : "none";
    this.erase(map, id);
    this.ensureImages(map, layer, plan);
    // Tracked before the first engine call, so a failure part way is still erased next time.
    const drawn: DrawnEngineLayers = {
      source,
      sourceType: plan.source.type,
      layers: [],
      planned: plan.layers,
      points: plan.points ?? [],
      lines: plan.lines ?? [],
      polygons: plan.polygons ?? [],
    };
    this.drawn.set(id, drawn);
    if (template) {
      this.host.tileSources.register(source, id, template, carried);
      this.host.tileRequests.register(
        source,
        template,
        this.revalidating.has(id) ? "no-cache" : undefined,
      );
      if (plan.source.type === "vector") {
        this.host.vectorSources.register(source, id, template);
      }
    }
    map.addSource(source, plan.source as unknown as SourceSpecification);
    const above = this.layerAbove(map, id);
    for (const engineLayer of plan.layers) {
      drawn.layers.push(engineLayer.id);
      map.addLayer(engineLayer as unknown as LayerSpecification, above);
    }
    this.applyOpacity(map, id);
  }

  /** Paints the engine layers of a drawn layer at the opacity set for it, if any. */
  private applyOpacity(map: MapLibreMap, id: string): void {
    const opacity = this.opacities.get(id);
    if (opacity === undefined) {
      return;
    }
    for (const layer of this.drawn.get(id)?.planned ?? []) {
      for (const [property, value] of opacityPaint(layer, opacity)) {
        map.setPaintProperty(layer.id, property, value);
      }
    }
  }

  /** The ids of the layers the store holds, bottom first: the named ones, then those the order does not name in the order they were first set. */
  private stacked(): string[] {
    const named = new Set(this.stack);
    return [
      ...this.stack.filter((id) => this.layers.has(id)),
      ...[...this.layers.keys()].filter((id) => !named.has(id)),
    ];
  }

  /** The engine layer the layers of `id` go under: the lowest drawn one of the layers stacked above it, or none to go on top. */
  private layerAbove(map: MapLibreMap, id: string): string | undefined {
    const stacked = this.stacked();
    for (const other of stacked.slice(stacked.indexOf(id) + 1)) {
      const first = this.drawn.get(other)?.layers[0];
      if (first && map.getLayer(first)) {
        return first;
      }
    }
    return undefined;
  }

  /**
   * Puts the data layers in stack order, moving only those out of place: the
   * longest run already in order stays, and each other layer's engine layers
   * go directly under the layer above it.
   */
  private order(map: MapLibreMap): void {
    const place = new Map(map.getLayersOrder().map((id, index) => [id, index]));
    const units = this.stacked().flatMap((id) => {
      const layers = (this.drawn.get(id)?.layers ?? []).filter((layerId) =>
        place.has(layerId),
      );
      return layers.length > 0 ? [layers] : [];
    });
    const stay = longestIncreasingRun(
      units.map((layers) => place.get(layers[0] as string) as number),
    );
    let above: string | undefined;
    for (let index = units.length - 1; index >= 0; index--) {
      const layers = units[index] as string[];
      if (!stay.has(index)) {
        for (const layerId of layers) {
          map.moveLayer(layerId, above);
        }
      }
      above = layers[0];
    }
  }

  /** The drawn engine layers of one kind of tappable feature that the style has now. */
  private tappable(
    map: MapLibreMap,
    kind: "points" | "lines" | "polygons",
  ): string[] {
    return [...this.drawn.values()]
      .flatMap((drawn) => drawn[kind])
      .filter((layerId) => map.getLayer(layerId) !== undefined);
  }
}
