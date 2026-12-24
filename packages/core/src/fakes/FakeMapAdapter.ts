// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { distanceMeters, EARTH_RADIUS_METERS } from "../draw/geo";
import {
  dragHandle,
  type HandleGesture,
  type HandlePointer,
  handleReach,
  pressHandle,
} from "../draw/gesture";
import { hitTestHandle, type ProjectedHandle } from "../draw/hit";
import { wrapLongitude } from "../globe/longitude";
import { placePoint } from "../globe/placement";
import { mapMetersPerPixel } from "../globe/resolution";
import { planRequestedImage, refuseBoxOnGlobe } from "../imageExport/plan";
import type { VectorTileEncoding } from "../layers/definition";
import { wrapBearing } from "../numbers/angles";
import { clamp } from "../numbers/clamp";
import type { AttributionEntry, BasemapDefinition } from "../ports/basemap";
import {
  MapEngineError,
  type MapEngineErrorReason,
  MapImageExportError,
} from "../ports/errors";
import type { Bounds, LatLng, PixelPoint, ViewState } from "../ports/geometry";
import type {
  MapAdapter,
  MapAdapterFactory,
  MapClickEvent,
  MapEditHandle,
  MapEvents,
  MapFeature,
  MapFeatureHit,
  MapFitOptions,
  MapHeatmap,
  MapHostElement,
  MapImageOptions,
  MapMountOptions,
  MapProjection,
  MapShapes,
  MapStyledShapes,
  MapTileOverlay,
  MapVectorTiles,
} from "../ports/map";
import {
  MAX_MERCATOR_LATITUDE,
  mercatorProject,
  mercatorUnproject,
} from "../zoom/zoom";
import { pngHeader } from "./pngHeader";

const FAKE_ENGINE_CREDIT: AttributionEntry = {
  text: "Fake engine",
  href: "https://fake-engine.invalid",
};

/**
 * The view a {@link FakeMapAdapter} starts with before it is mounted.
 *
 * @internal
 */
export const DEFAULT_FAKE_VIEW: ViewState = Object.freeze({
  center: Object.freeze({ lat: 0, lng: 0 }),
  zoom: 2,
  bearing: 0,
});

/**
 * Options for {@link FakeMapAdapter}.
 *
 * @beta See {@link MapAdapter}.
 */
export interface FakeMapAdapterOptions {
  /** Makes `mount` reject with a `MapEngineError` of this kind. */
  readonly failMount?: MapEngineErrorReason;
}

/**
 * A host element double of a fixed size, recording focus calls.
 *
 * @beta See {@link MapAdapter}.
 */
export class FakeMapHost implements MapHostElement {
  /** The options of every `focus` call, in order. */
  readonly focusCalls: ({ preventScroll?: boolean } | undefined)[] = [];

  constructor(
    /** The width in pixels that `getBoundingClientRect` reports. */
    readonly width = 800,
    /** The height in pixels that `getBoundingClientRect` reports. */
    readonly height = 600,
  ) {}

  /** Records the call in `focusCalls`. */
  focus(options?: { preventScroll?: boolean }): void {
    this.focusCalls.push(options);
  }

  /** The fixed width and height, with `left` and `top` of 0. */
  getBoundingClientRect(): {
    readonly width: number;
    readonly height: number;
    readonly left: number;
    readonly top: number;
  } {
    return { width: this.width, height: this.height, left: 0, top: 0 };
  }
}

type Handler = (payload: never) => void;

/** What a deferred basemap swap waits on (see `FakeMapAdapter.deferNextBasemap`). */
interface SwapGate {
  readonly promise: Promise<void>;
}

type DataLayer =
  | { readonly kind: "features"; readonly features: readonly MapFeature[] }
  | { readonly kind: "tiles"; readonly overlay: MapTileOverlay }
  | { readonly kind: "shapes"; readonly shapes: MapShapes }
  | { readonly kind: "styled"; readonly layer: MapStyledShapes }
  | { readonly kind: "vector"; readonly layer: MapVectorTiles }
  | { readonly kind: "heatmap"; readonly heatmap: MapHeatmap };

/**
 * A data layer as an engine draws it, lowest first, for tests and the map
 * adapter contract to compare adapters by.
 *
 * @beta It is a member of the map adapter port's fake, and that port is not
 * settled.
 */
export type DrawnLayer =
  | {
      readonly id: string;
      readonly kind: "features" | "shapes";
      readonly count: number;
    }
  | {
      readonly id: string;
      readonly kind: "tiles";
      readonly tiles: string;
    }
  | {
      readonly id: string;
      readonly kind: "styled";
      readonly geometry: "area" | "line";
      readonly count: number;
    }
  | {
      readonly id: string;
      readonly kind: "vector";
      readonly tiles: string;
      readonly sourceLayers: readonly string[];
      /** The encoding the source declares, left out when it declares none. */
      readonly encoding?: VectorTileEncoding;
    }
  | {
      readonly id: string;
      readonly kind: "heatmap";
      readonly source: "points" | "vector";
      /** The points drawn, or 0 for a vector source. */
      readonly count: number;
    };

function firstPosition(
  geometry: MapStyledShapes["shapes"][number]["geometry"],
): readonly [number, number] | null {
  switch (geometry.type) {
    case "Point":
      return geometry.coordinates;
    case "LineString":
      return geometry.coordinates[0] ?? null;
    case "MultiLineString":
    case "Polygon":
      return geometry.coordinates[0]?.[0] ?? null;
    case "MultiPolygon":
      return geometry.coordinates[0]?.[0]?.[0] ?? null;
  }
}

/**
 * A pure in-memory {@link MapAdapter}: no engine, no DOM, no timers.
 *
 * How to script it:
 * - Pass `failMount: "webgl-unavailable"` (or `"load-failed"`) to make
 *   `mount` reject with a `MapEngineError`.
 * - Mount it into a {@link FakeMapHost}; the host's size (800 by 600 by
 *   default) sets the pixel space used by `project` and `unproject`.
 * - Drive events with `simulateClick`, `simulateTileError`,
 *   `simulateLoading`, `simulateUserZoom` (a wheel, pinch or double-click)
 *   `simulateFatalError` (the engine stopping after it loaded), and
 *   `simulatePointerDown`, `simulatePointerMove` and `simulatePointerUp` (a
 *   mouse or finger on the map, which drive edit handles). Call
 *   `failNextBasemap` to make the next swap fail. `setView`, `zoomIn`, `panBy` and the rest emit real
 *   `move`, `zoom`, `rotate` and `moveEnd` events, and only when something
 *   changed.
 * - Inspect `mountCount`, `destroyed`, `animationEnabled`, `keyboardEnabled`
 *   and `focusCount`.
 *
 * Animation options are accepted and ignored, because every change is
 * immediate. `project` ignores the bearing.
 *
 * @beta See {@link MapAdapter}.
 */
export class FakeMapAdapter implements MapAdapter {
  /** The credit the fake's imaginary engine declares. */
  readonly credits: readonly AttributionEntry[] = [FAKE_ENGINE_CREDIT];
  /** The tile placeholders the fake's imaginary engine fills: the tile's zoom, column and row. */
  readonly urlPlaceholders: readonly string[] = ["z", "x", "y"];
  /** How many times `mount` has succeeded. */
  mountCount = 0;
  /** How many times `focus` has been called. */
  focusCount = 0;
  /** Whether animation is on. It starts on and follows `mount`'s `reducedMotion` and `setAnimationEnabled`; the fake itself never animates. */
  animationEnabled = true;
  /** Whether the engine's own key handling is on, as `setKeyboardEnabled` last set it. */
  keyboardEnabled = true;
  /** The shape the map was last asked to draw. */
  projection: MapProjection = "flat";

  readonly #failMount: MapEngineErrorReason | undefined;
  #failNextBasemap = false;
  /** The next swap waits on this until the test settles it. */
  #nextSwapGate: SwapGate | null = null;
  /** The basemap a swap in flight is loading, until it has loaded or failed. */
  #swapTarget: BasemapDefinition | null = null;
  #view: ViewState = DEFAULT_FAKE_VIEW;
  #basemap: BasemapDefinition | null = null;
  #host: MapHostElement | null = null;
  #hostSize = { width: 800, height: 600 };
  #destroyed = false;
  readonly #listeners = new Map<keyof MapEvents, Set<Handler>>();
  readonly #dataLayers = new Map<string, DataLayer>();
  /** The map ids `setLayerOrder` last named, bottom first. */
  #layerOrder: readonly string[] = [];
  readonly #opacities = new Map<string, number>();
  /** The tiles each tile layer reported as slow or missing, until they load or change. */
  readonly #reportedTiles = new Map<string, string>();
  /** The vector layers that reported their tiles in the wrong format, until they are drawn again or removed. */
  readonly #reportedFormats = new Set<string>();
  readonly #refreshed: string[] = [];
  #hitsAtPointer: readonly MapFeatureHit[] = [];
  #failNextImage = false;
  #stallImageTiles = false;
  /** The options of every `toImage` call, in order. */
  readonly imageRequests: (MapImageOptions | undefined)[] = [];
  #handles: readonly MapEditHandle[] = [];
  #gesture: HandleGesture | null = null;
  #hovered: string | null = null;
  #swallowClick = false;

  constructor(options: FakeMapAdapterOptions = {}) {
    this.#failMount = options.failMount;
  }

  /** True after `destroy`, until the next successful `mount`. */
  get destroyed(): boolean {
    return this.#destroyed;
  }

  /** Records the host and its size and emits `load`. It rejects with a `MapEngineError` when `failMount` was given. */
  async mount(host: MapHostElement, options: MapMountOptions): Promise<void> {
    if (this.#failMount !== undefined) {
      throw new MapEngineError(this.#failMount);
    }
    const { width, height } = host.getBoundingClientRect();
    this.#host = host;
    this.#hostSize = { width, height };
    this.#basemap = options.basemap;
    this.#view = this.#normalize(options.view);
    this.animationEnabled = !options.reducedMotion;
    this.projection = options.projection ?? "flat";
    this.#destroyed = false;
    this.mountCount += 1;
    this.#emit("load", undefined);
  }

  /** Marks the adapter destroyed and drops every listener. Safe to call twice. */
  destroy(): void {
    this.#destroyed = true;
    this.#host = null;
    this.#listeners.clear();
  }

  /** The current view. */
  getView(): ViewState {
    return this.#view;
  }

  /** Applies the given parts of the view at once and emits `move`, `zoom`, `rotate` and `moveEnd` for what changed. Nothing is emitted when nothing changed. */
  setView(view: Partial<ViewState>): void {
    this.#applyView({ ...this.#view, ...view });
  }

  /** Raises the zoom by one, through `setView`. */
  zoomIn(): void {
    this.setView({ zoom: this.#view.zoom + 1 });
  }

  /** Lowers the zoom by one, through `setView`. */
  zoomOut(): void {
    this.setView({ zoom: this.#view.zoom - 1 });
  }

  /** Moves the center by screen pixels, keeping it on the world, through `setView`. */
  panBy(dx: number, dy: number): void {
    if (dx === 0 && dy === 0) {
      return;
    }
    const { zoom, center } = this.#view;
    const world = mercatorProject(center, zoom);
    const limit = mercatorProject(
      { lat: -MAX_MERCATOR_LATITUDE, lng: 0 },
      zoom,
    );
    this.setView({
      center: mercatorUnproject(
        { x: world.x + dx, y: clamp(world.y + dy, 0, limit.y) },
        zoom,
      ),
    });
  }

  /** Adds the degrees to the bearing, through `setView`. */
  rotateBy(degrees: number): void {
    this.setView({ bearing: this.#view.bearing + degrees });
  }

  /** Sets the bearing to zero, through `setView`. */
  resetBearing(): void {
    this.setView({ bearing: 0 });
  }

  /** Sets the view to the box's center and the zoom that fits it inside the padding and the host's size, not past `maxZoom`. */
  fitBounds(bounds: Bounds, options: MapFitOptions = {}): void {
    const { top = 0, right = 0, bottom = 0, left = 0 } = options.padding ?? {};
    const southWest = mercatorProject(
      { lat: bounds.south, lng: bounds.west },
      0,
    );
    const northEast = mercatorProject(
      { lat: bounds.north, lng: bounds.east },
      0,
    );
    const spanX = Math.abs(northEast.x - southWest.x);
    const spanY = Math.abs(southWest.y - northEast.y);
    const availableX = Math.max(1, this.#hostSize.width - left - right);
    const availableY = Math.max(1, this.#hostSize.height - top - bottom);
    const fitted = Math.min(
      Math.log2(availableX / spanX),
      Math.log2(availableY / spanY),
    );
    this.setView({
      center: {
        lat: (bounds.south + bounds.north) / 2,
        lng: wrapLongitude((bounds.west + bounds.east) / 2),
      },
      zoom: Math.min(fitted, options.maxZoom ?? Number.POSITIVE_INFINITY),
    });
  }

  /** The mounted basemap's `minZoom`, or 0 before one is set. */
  getMinZoom(): number {
    return this.#basemap?.minZoom ?? 0;
  }

  /** The mounted basemap's `maxZoom`, or 18 before one is set. */
  getMaxZoom(): number {
    return this.#basemap?.maxZoom ?? 18;
  }

  /** The pixel of a position in the host's size, centered on the view. It ignores the bearing. */
  project(latlng: LatLng): PixelPoint {
    const { center, zoom } = this.#view;
    const world = mercatorProject(latlng, zoom);
    const origin = mercatorProject(center, zoom);
    return {
      x: world.x - origin.x + this.#hostSize.width / 2,
      y: world.y - origin.y + this.#hostSize.height / 2,
    };
  }

  /** On a globe, a place more than a quarter of the way round from the center is out of sight. */
  isVisible(latlng: LatLng): boolean {
    return (
      this.projection === "flat" ||
      distanceMeters(this.#view.center, latlng) <=
        (Math.PI / 2) * EARTH_RADIUS_METERS
    );
  }

  /** Records the shape the map is asked to draw. It changes `isVisible` and `metersPerPixel`. */
  setProjection(projection: MapProjection): void {
    this.projection = projection;
  }

  /** The position under a pixel, with its longitude wrapped, the inverse of `project`. */
  unproject(point: PixelPoint): LatLng {
    const { center, zoom } = this.#view;
    const origin = mercatorProject(center, zoom);
    const position = mercatorUnproject(
      {
        x: point.x - this.#hostSize.width / 2 + origin.x,
        y: point.y - this.#hostSize.height / 2 + origin.y,
      },
      zoom,
    );
    return { lat: position.lat, lng: wrapLongitude(position.lng) };
  }

  /** The ground resolution at a latitude, for the flat or globe shape the map was last given. */
  metersPerPixel(lat: number = this.#view.center.lat): number {
    const { center, zoom } = this.#view;
    return mapMetersPerPixel(this.projection, lat, center.lat, zoom);
  }

  /** Swaps the basemap and emits `load`. It rejects with a `MapEngineError` when `failNextBasemap` or a deferred swap says so, and the old basemap stays. */
  async setBasemap(basemap: BasemapDefinition): Promise<void> {
    if (this.#failNextBasemap) {
      this.#failNextBasemap = false;
      throw new MapEngineError(
        "load-failed",
        "The fake basemap style could not be loaded.",
      );
    }
    this.#swapTarget = basemap;
    const gate = this.#nextSwapGate;
    this.#nextSwapGate = null;
    if (gate) {
      try {
        await gate.promise;
      } catch (error) {
        if (this.#swapTarget === basemap) {
          this.#swapTarget = null;
        }
        throw error;
      }
    }
    if (this.#swapTarget !== basemap) {
      // A newer swap took over while this one waited: nothing loaded.
      return;
    }
    this.#swapTarget = null;
    this.#basemap = basemap;
    this.#applyView(this.#view);
    this.#emit("load", undefined);
  }

  /**
   * Makes the next `setBasemap` wait, as a real style that is still
   * downloading does, until `resolve` (the swap loads) or `reject` (it fails
   * with a `load-failed` `MapEngineError` and the last basemap stays). While
   * it waits the basemap is the old one, and `toImage` refuses.
   */
  deferNextBasemap(): {
    readonly resolve: () => void;
    readonly reject: () => void;
  } {
    let resolve = () => {};
    let reject = () => {};
    const promise = new Promise<void>((done, fail) => {
      resolve = done;
      reject = () =>
        fail(
          new MapEngineError(
            "load-failed",
            "The fake basemap style could not be loaded.",
          ),
        );
    });
    // The caller may never settle a deferred swap it no longer needs.
    promise.catch(() => {});
    this.#nextSwapGate = { promise };
    return { resolve, reject };
  }

  /** Records whether animation is on in `animationEnabled`. */
  setAnimationEnabled(enabled: boolean): void {
    this.animationEnabled = enabled;
  }

  /** Records whether the engine's own key handling is on in `keyboardEnabled`. */
  setKeyboardEnabled(enabled: boolean): void {
    this.keyboardEnabled = enabled;
  }

  /** Counts the call and focuses the mounted host without scrolling. */
  focus(): void {
    this.focusCount += 1;
    this.#host?.focus({ preventScroll: true });
  }

  /** Subscribes to an event. Returns the function that unsubscribes. */
  on<K extends keyof MapEvents>(
    event: K,
    handler: (payload: MapEvents[K]) => void,
  ): () => void {
    const handlers = this.#listeners.get(event) ?? new Set<Handler>();
    handlers.add(handler as Handler);
    this.#listeners.set(event, handlers);
    return () => {
      handlers.delete(handler as Handler);
    };
  }

  /** Stores the layer under the id, replacing whatever was there and keeping its place. `drawnLayers` reports it. */
  setFeatureLayer(id: string, features: readonly MapFeature[]): void {
    this.#dataLayers.set(id, { kind: "features", features: [...features] });
  }

  /** Stores the overlay under the id. A new `tiles` template forgets any slow or unavailable report for the layer. */
  setTileLayer(id: string, overlay: MapTileOverlay): void {
    if (this.#reportedTiles.get(id) !== overlay.tiles) {
      this.#reportedTiles.delete(id);
    }
    this.#dataLayers.set(id, { kind: "tiles", overlay });
  }

  /** Stores the shapes under the id, replacing whatever was there and keeping its place. */
  setShapeLayer(id: string, shapes: MapShapes): void {
    this.#dataLayers.set(id, { kind: "shapes", shapes });
  }

  /** Stores the styled shapes under the id, replacing whatever was there and keeping its place. */
  setStyledShapes(id: string, layer: MapStyledShapes): void {
    this.#dataLayers.set(id, { kind: "styled", layer });
  }

  /** Stores the vector layer under the id, replacing whatever was there and keeping its place. */
  setVectorLayer(id: string, layer: MapVectorTiles): void {
    this.#reportedFormats.delete(id);
    this.#dataLayers.set(id, { kind: "vector", layer });
  }

  /** Stores the heatmap under the id, replacing whatever was there and keeping its place. */
  setHeatmapLayer(id: string, heatmap: MapHeatmap): void {
    this.#reportedFormats.delete(id);
    this.#dataLayers.set(id, { kind: "heatmap", heatmap });
  }

  /** Keeps the order the data layers are drawn in; see `MapAdapter.setLayerOrder`. */
  setLayerOrder(ids: readonly string[]): void {
    this.#layerOrder = [...ids];
  }

  /** Keeps the opacity of a data layer, drawn or not; see `MapAdapter.setLayerOpacity`. */
  setLayerOpacity(id: string, opacity: number): void {
    this.#opacities.set(id, opacity);
  }

  /** The opacity set for a layer, 1 where none was set. */
  opacityOf(id: string): number {
    return this.#opacities.get(id) ?? 1;
  }

  /** Records the refresh of a drawn tile layer, vector layer or heatmap of vector tiles. Anything else is ignored, as the engine ignores it. */
  refreshLayer(id: string): void {
    const layer = this.#dataLayers.get(id);
    if (
      layer?.kind === "tiles" ||
      layer?.kind === "vector" ||
      (layer?.kind === "heatmap" && layer.heatmap.source.kind === "vector")
    ) {
      this.#refreshed.push(id);
    }
  }

  /** The layers `refreshLayer` was asked to refresh while they were drawn, in order. */
  refreshedLayers(): readonly string[] {
    return [...this.#refreshed];
  }

  /** Forgets the layer under the id. Does nothing for an unknown id. */
  removeLayer(id: string): void {
    this.#reportedTiles.delete(id);
    this.#reportedFormats.delete(id);
    this.#opacities.delete(id);
    this.#dataLayers.delete(id);
  }

  /**
   * The features most recently scripted under the pointer with
   * `simulateFeatureHits` or `simulateFeatureClick`, still drawn, in the order
   * scripted, whatever the stack: a real adapter lists them topmost first, but
   * the fake cannot find them by position, so a test says what is there and in
   * which order.
   */
  featuresAt(_point: PixelPoint): readonly MapFeatureHit[] {
    return this.#hitsAtPointer.filter((hit) => this.#hasFeature(hit));
  }

  /** The box covering the host's four corners, unprojected. */
  getBounds(): Bounds {
    const { width, height } = this.#hostSize;
    const corners = [
      this.unproject({ x: 0, y: 0 }),
      this.unproject({ x: width, y: 0 }),
      this.unproject({ x: 0, y: height }),
      this.unproject({ x: width, y: height }),
    ];
    const lats = corners.map((corner) => corner.lat);
    const lngs = corners.map((corner) => corner.lng);
    return {
      west: Math.min(...lngs),
      south: Math.min(...lats),
      east: Math.max(...lngs),
      north: Math.max(...lats),
    };
  }

  /** Resolves with a PNG header of the requested size, enough to read the size back. It rejects as `export-failed` while a basemap swap is loading, or when `failNextImage` or `stallNextImageTiles` says so. */
  async toImage(options?: MapImageOptions): Promise<Blob> {
    this.imageRequests.push(options);
    if (this.#failNextImage) {
      this.#failNextImage = false;
      throw new MapEngineError(
        "export-failed",
        "The fake map could not produce an image.",
      );
    }
    if (this.#host === null) {
      throw new MapEngineError("export-failed", "The map is not mounted.");
    }
    this.#refuseExport();
    // The size of the map on screen as the MapLibre adapter reads it: the
    // layout size, which the DOM's `clientWidth` and `clientHeight` give as
    // whole pixels rounded to the nearest.
    const screen = {
      width: Math.round(this.#hostSize.width),
      height: Math.round(this.#hostSize.height),
    };
    const requested = planRequestedImage(options ?? {}, {
      size: screen,
      view: this.#view,
    });
    if (requested) {
      refuseBoxOnGlobe(requested.view, this.projection);
    }
    // A real engine waits for its tiles here, and a swap can start meanwhile.
    await Promise.resolve();
    this.#refuseExport();
    if (requested && this.#stallImageTiles) {
      this.#stallImageTiles = false;
      throw new MapImageExportError(
        "timeout",
        "The fake map's tiles did not finish loading.",
      );
    }
    // A PNG header of the image's size, so the blob is recognizably an image
    // without an encoder and a test can read the size back.
    const { width, height } = requested
      ? { width: requested.pixelWidth, height: requested.pixelHeight }
      : screen;
    return new Blob([pngHeader(width, height)], { type: "image/png" });
  }

  /** Refuses an image while a swap is loading. */
  #refuseExport(): void {
    if (this.#swapTarget !== null) {
      throw new MapEngineError(
        "export-failed",
        "The basemap is still loading, so the map cannot be saved yet.",
      );
    }
  }

  /** Makes the next `toImage` reject with an `export-failed` `MapEngineError`. */
  failNextImage(): void {
    this.#failNextImage = true;
  }

  /**
   * Makes the next `toImage` that asks for a size, a pixel ratio or a view
   * reject with a `timeout` `MapImageExportError`, as when its tiles never
   * finish loading.
   */
  stallNextImageTiles(): void {
    this.#stallImageTiles = true;
  }

  /** Replaces the handles, and ends a hover on a handle that is no longer there. */
  setEditHandles(handles: readonly MapEditHandle[]): void {
    this.#handles = [...handles];
    if (this.#hovered !== null && !this.#hasHandle(this.#hovered)) {
      this.#hovered = null;
      this.#emit("handleHover", null);
    }
  }

  /** The edit handles last set. */
  editHandles(): readonly MapEditHandle[] {
    return this.#handles;
  }

  /**
   * A mouse or finger going down at a position. On a handle it starts a
   * `handleDrag`; anywhere else it starts nothing.
   */
  simulatePointerDown(latlng: LatLng, pointer: HandlePointer = "mouse"): void {
    this.#swallowClick = false;
    const gesture = pressHandle(
      this.#projectedHandles(),
      this.project(latlng),
      pointer,
    );
    this.#gesture = gesture;
    if (gesture) {
      this.#emit("handleDrag", {
        id: gesture.id,
        phase: "start",
        position: latlng,
        moved: false,
      });
    }
  }

  /**
   * The pointer moving to a position. During a press on a handle, once it
   * has left the click tolerance, it reports `move`; otherwise a mouse
   * reports `handleHover` as it crosses handles.
   */
  simulatePointerMove(latlng: LatLng, pointer: HandlePointer = "mouse"): void {
    const point = this.project(latlng);
    if (this.#gesture) {
      this.#gesture = dragHandle(this.#gesture, point);
      if (this.#gesture.moved) {
        this.#emit("handleDrag", {
          id: this.#gesture.id,
          phase: "move",
          position: latlng,
          moved: true,
        });
      }
      return;
    }
    if (pointer !== "mouse") {
      return;
    }
    const hit = hitTestHandle(
      this.#projectedHandles(),
      point,
      handleReach("mouse"),
    );
    const id = hit?.id ?? null;
    if (id !== this.#hovered) {
      this.#hovered = id;
      this.#emit("handleHover", id);
    }
  }

  /**
   * The pointer going up at a position. It ends a press on a handle, and the
   * `click` that would follow it is then dropped, as an engine's is.
   */
  simulatePointerUp(latlng: LatLng): void {
    const gesture = this.#gesture;
    this.#gesture = null;
    if (!gesture) {
      return;
    }
    this.#swallowClick = true;
    this.#emit("handleDrag", {
      id: gesture.id,
      phase: "end",
      position: latlng,
      moved: gesture.moved,
    });
  }

  #hasHandle(id: string): boolean {
    return this.#handles.some((handle) => handle.id === id);
  }

  /** The handles that can be pressed: each where the overlay draws it, none beyond the horizon. */
  #projectedHandles(): ProjectedHandle[] {
    const placement = {
      projection: this.projection,
      view: this.#view,
      project: (position: LatLng) => this.project(position),
      isVisible: (position: LatLng) => this.isVisible(position),
    };
    return this.#handles.flatMap((handle) => {
      const point = placePoint(handle.position, placement);
      return point ? [{ id: handle.id, kind: handle.kind, point }] : [];
    });
  }

  /**
   * The data layers drawn, lowest first: the ones `setLayerOrder` names in the
   * order given, then those it does not name in the order they were first set.
   */
  drawnLayers(): DrawnLayer[] {
    const named = new Set(this.#layerOrder);
    const unnamed = [...this.#dataLayers].filter(([id]) => !named.has(id));
    const listed = this.#layerOrder.flatMap((id) => {
      const layer = this.#dataLayers.get(id);
      return layer ? ([[id, layer]] as const) : [];
    });
    return [...listed, ...unnamed].map(([id, layer]): DrawnLayer => {
      if (layer.kind === "features") {
        return { id, kind: "features", count: layer.features.length };
      }
      if (layer.kind === "shapes") {
        return { id, kind: "shapes", count: layer.shapes.geometries.length };
      }
      if (layer.kind === "styled") {
        return {
          id,
          kind: "styled",
          geometry: layer.layer.geometry,
          count: layer.layer.shapes.length,
        };
      }
      if (layer.kind === "vector") {
        return {
          id,
          kind: "vector",
          tiles: layer.layer.source.tiles,
          sourceLayers: layer.layer.layers.map((item) => item.sourceLayer),
          ...(layer.layer.source.encoding
            ? { encoding: layer.layer.source.encoding }
            : {}),
        };
      }
      if (layer.kind === "heatmap") {
        const { source } = layer.heatmap;
        return {
          id,
          kind: "heatmap",
          source: source.kind,
          count: source.kind === "points" ? source.points.length : 0,
        };
      }
      return {
        id,
        kind: "tiles",
        tiles: layer.overlay.tiles,
      };
    });
  }

  /** The polygons or lines drawn for a styled layer, or undefined when none is drawn under `id`. */
  styledShapesOf(id: string): MapStyledShapes | undefined {
    const layer = this.#dataLayers.get(id);
    return layer?.kind === "styled" ? layer.layer : undefined;
  }

  /** The vector tile layer drawn under `id`, or undefined. */
  vectorLayerOf(id: string): MapVectorTiles | undefined {
    const layer = this.#dataLayers.get(id);
    return layer?.kind === "vector" ? layer.layer : undefined;
  }

  /** The heatmap drawn under `id`, or undefined. */
  heatmapOf(id: string): MapHeatmap | undefined {
    const layer = this.#dataLayers.get(id);
    return layer?.kind === "heatmap" ? layer.heatmap : undefined;
  }

  #hasFeature(hit: MapFeatureHit): boolean {
    const layer = this.#dataLayers.get(hit.layerId);
    if (layer?.kind === "features") {
      return layer.features.some((feature) => feature.id === hit.featureId);
    }
    if (layer?.kind === "styled") {
      return layer.layer.shapes.some((shape) => shape.id === hit.featureId);
    }
    return false;
  }

  /** The points drawn for a feed layer, or undefined when none is drawn under `id`. */
  featuresOf(id: string): readonly MapFeature[] | undefined {
    const layer = this.#dataLayers.get(id);
    return layer?.kind === "features" ? layer.features : undefined;
  }

  /**
   * Emits `featureClick` and then `click` for a tap on a drawn point, polygon or
   * line, as an engine does. A feature that is not drawn gets nothing.
   */
  simulateFeatureClick(layerId: string, featureId: string): void {
    this.simulateFeatureHits([{ layerId, featureId }]);
  }

  /**
   * Emits `featureClick` for a tap that lands on several features at once,
   * topmost first, and then `click`. Only features that are drawn count, each
   * once; with none drawn nothing is emitted. They are also what
   * `featuresAt` then reports.
   */
  simulateFeatureHits(hits: readonly MapFeatureHit[]): void {
    const seen = new Set<string>();
    const drawn = hits.filter((hit) => {
      const key = `${hit.layerId}\u0000${hit.featureId}`;
      if (seen.has(key) || !this.#hasFeature(hit)) {
        return false;
      }
      seen.add(key);
      return true;
    });
    this.#hitsAtPointer = drawn;
    const [top] = drawn;
    if (!top) {
      return;
    }
    this.#emit("featureClick", { ...top, hits: drawn });
    this.simulateClick(this.#centerOf(top));
  }

  #centerOf(hit: MapFeatureHit): LatLng {
    const layer = this.#dataLayers.get(hit.layerId);
    if (layer?.kind === "features") {
      const feature = layer.features.find((f) => f.id === hit.featureId);
      if (feature) {
        return feature.position;
      }
    }
    if (layer?.kind === "styled") {
      const shape = layer.layer.shapes.find((s) => s.id === hit.featureId);
      const first = shape ? firstPosition(shape.geometry) : null;
      if (first) {
        return { lng: first[0], lat: first[1] };
      }
    }
    return this.#view.center;
  }

  /** Emits a `click` at a position, with the given `features`. */
  simulateClick(
    latlng: LatLng,
    features: MapClickEvent["features"] = [],
  ): void {
    if (this.#swallowClick) {
      this.#swallowClick = false;
      return;
    }
    this.#emit("click", {
      position: { lat: latlng.lat, lng: wrapLongitude(latlng.lng) },
      point: this.project(latlng),
      features,
    });
  }

  /** Emits a `tileError`. */
  simulateTileError(): void {
    this.#emit("tileError", undefined);
  }

  /**
   * Emits `basemapUnavailable` for the basemap it draws, as an engine does
   * when every tile of it failed and none loaded. Before `mount` it does
   * nothing, because nothing is drawn.
   */
  simulateBasemapUnavailable(): void {
    if (this.#basemap) {
      this.#emit("basemapUnavailable", this.#basemap);
    }
  }

  /**
   * Emits `tileLayerUnavailable` for the tile layer `layerId` as it is drawn,
   * as an engine does when every tile of it failed and none loaded. A layer
   * that is not a drawn tile layer has no tiles, so nothing is emitted.
   */
  simulateTileLayerFailure(layerId: string): void {
    this.#reportTileLayer(layerId, "tileLayerUnavailable");
  }

  /**
   * Emits `tileLayerWrongFormat` for the vector layer `layerId`, or the
   * heatmap of vector tiles of that id, as it is drawn, as an engine does when it could not read the layer's tiles in the encoding
   * the source declares and none loaded. A layer that is not a drawn vector
   * layer emits nothing, and a layer reports it at most once each time it is
   * drawn.
   */
  simulateTileFormatFailure(layerId: string): void {
    const tiles = this.#vectorTiles(layerId);
    if (tiles === undefined || this.#reportedFormats.has(layerId)) {
      return;
    }
    this.#reportedFormats.add(layerId);
    this.#emit("tileLayerWrongFormat", { layerId, tiles });
  }

  /** The tile address of a drawn layer that reads vector tiles, a heatmap of them included. */
  #vectorTiles(layerId: string): string | undefined {
    const layer = this.#dataLayers.get(layerId);
    if (layer?.kind === "vector") {
      return layer.layer.source.tiles;
    }
    return layer?.kind === "heatmap" && layer.heatmap.source.kind === "vector"
      ? layer.heatmap.source.source.tiles
      : undefined;
  }

  /**
   * Emits `tileLayerSlow` for the tile layer `layerId` as it is drawn, as an
   * engine does when none of its tiles has loaded for longer than its wait. A
   * layer that is not a drawn tile layer has no tiles, so nothing is emitted,
   * and a layer reports it at most once for the tiles it is set to, and not
   * once it has reported no tiles.
   */
  simulateTileLayerSlow(layerId: string): void {
    const layer = this.#dataLayers.get(layerId);
    if (
      layer?.kind === "tiles" &&
      this.#reportedTiles.get(layerId) !== layer.overlay.tiles
    ) {
      this.#reportTileLayer(layerId, "tileLayerSlow");
    }
  }

  /**
   * Emits `tileLayerRecovered` for the tile layer `layerId`, as an engine does
   * when a tile loads after the layer reported slow tiles or no tiles, or a
   * vector layer reported its tiles in the wrong format. A layer
   * that has not reported (or has since been set to other tiles, or removed)
   * emits nothing, and the reports of one drawing are ended by one recovery.
   */
  simulateTileLayerRecovery(layerId: string): void {
    const layer = this.#dataLayers.get(layerId);
    const tiles = this.#reportedTiles.get(layerId);
    if (layer?.kind === "tiles" && tiles === layer.overlay.tiles) {
      this.#reportedTiles.delete(layerId);
      this.#emit("tileLayerRecovered", { layerId, tiles });
    }
    const vectorTiles = this.#vectorTiles(layerId);
    if (vectorTiles !== undefined && this.#reportedFormats.delete(layerId)) {
      this.#emit("tileLayerRecovered", { layerId, tiles: vectorTiles });
    }
  }

  #reportTileLayer(
    layerId: string,
    event: "tileLayerSlow" | "tileLayerUnavailable",
  ): void {
    const layer = this.#dataLayers.get(layerId);
    if (layer?.kind === "tiles") {
      this.#reportedTiles.set(layerId, layer.overlay.tiles);
      this.#emit(event, { layerId, tiles: layer.overlay.tiles });
    }
  }

  /** Emits `loading` with the given state. */
  simulateLoading(loading: boolean): void {
    this.#emit("loading", loading);
  }

  /**
   * Zooms to `zoom` the way a gesture the engine handles would: the view
   * events fire as for `setView`, and `userZoom` fires with them.
   */
  simulateUserZoom(zoom: number): void {
    this.#applyView({ ...this.#view, zoom }, true);
  }

  /**
   * Makes the next `setBasemap` reject with a `load-failed` `MapEngineError`,
   * leaving the current basemap, its zoom limits and the view as they were,
   * as a real engine does when a new style cannot load.
   */
  failNextBasemap(): void {
    this.#failNextBasemap = true;
  }

  /** Emits `fatalError`, as an engine that stopped working after it loaded. */
  simulateFatalError(): void {
    this.#emit(
      "fatalError",
      new MapEngineError("stopped", "The fake map engine stopped working."),
    );
  }

  #normalize(view: ViewState): ViewState {
    return {
      center: {
        lat: clamp(
          view.center.lat,
          -MAX_MERCATOR_LATITUDE,
          MAX_MERCATOR_LATITUDE,
        ),
        lng: wrapLongitude(view.center.lng),
      },
      zoom: clamp(view.zoom, this.getMinZoom(), this.getMaxZoom()),
      bearing: wrapBearing(view.bearing),
    };
  }

  #applyView(requested: ViewState, byUser = false): void {
    const previous = this.#view;
    const next = this.#normalize(requested);
    const moved =
      next.center.lat !== previous.center.lat ||
      next.center.lng !== previous.center.lng;
    const zoomed = next.zoom !== previous.zoom;
    const rotated = next.bearing !== previous.bearing;
    if (!moved && !zoomed && !rotated) {
      return;
    }
    this.#view = next;
    this.#emit("move", next);
    if (zoomed) {
      this.#emit("zoom", next);
      if (byUser) {
        this.#emit("userZoom", next);
      }
    }
    if (rotated) {
      this.#emit("rotate", next);
    }
    this.#emit("moveEnd", next);
  }

  #emit<K extends keyof MapEvents>(event: K, payload: MapEvents[K]): void {
    for (const handler of [...(this.#listeners.get(event) ?? [])]) {
      (handler as (payload: MapEvents[K]) => void)(payload);
    }
  }
}

/**
 * Builds a `MapAdapterFactory` of fakes. `onCreate` receives each adapter
 * built, so a test can script it.
 *
 * @beta See {@link MapAdapter}.
 */
export function createFakeMapAdapterFactory(
  onCreate?: (adapter: FakeMapAdapter) => void,
): MapAdapterFactory {
  return () => {
    const adapter = new FakeMapAdapter();
    onCreate?.(adapter);
    return adapter;
  };
}
