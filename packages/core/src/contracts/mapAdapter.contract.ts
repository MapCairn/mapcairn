// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { afterEach, describe, expect, it } from "vitest";
import type { DrawnLayer } from "../fakes/FakeMapAdapter";
import { FakeMessageCatalog } from "../fakes/FakeMessageCatalog";
import { readPngSize } from "../fakes/pngHeader";
import { wrapLongitude } from "../globe/longitude";
import { MAX_IMAGE_SIDE_PX } from "../imageExport/plan";
import { QUERY_PLACEHOLDERS } from "../layers/template";
import type { BasemapDefinition } from "../ports/basemap";
import { MapEngineError, MapImageExportError } from "../ports/errors";
import type { LatLng } from "../ports/geometry";
import type {
  MapAdapter,
  MapEditHandle,
  MapEvents,
  MapFeature,
  MapFeatureClick,
  MapHandleDrag,
  MapHeatmap,
  MapHostElement,
  MapImageOptions,
  MapMountOptions,
  MapShapeLook,
  MapShapes,
  MapStyledShapes,
  MapTileOverlay,
  MapVectorTiles,
} from "../ports/map";

/**
 * What the map contract needs besides the adapter itself. A real adapter
 * supplies its own: a host in jsdom or a browser, and ways to make its engine
 * report clicks, loading, tile errors, zoom gestures and a failure after load.
 *
 * @beta Part of the `MapAdapter` port, which can still change in a 1.x release.
 */
export interface MapAdapterControls {
  /** The element the adapter mounts into. */
  readonly host: MapHostElement;
  /** The size of `host` in pixels, as `getBoundingClientRect` reports it. */
  readonly hostSize: { readonly width: number; readonly height: number };
  /**
   * A basemap the adapter can mount. Its zoom limits must span at least four
   * zoom levels.
   */
  readonly basemap: BasemapDefinition;
  /** Waits until the engine has applied every change so far. A no-op for fakes. */
  settle(): Promise<void>;
  /** Makes the engine report a pointer click at a position. */
  simulateClick(latlng: LatLng): void;
  /** Makes the engine report a failed tile or style request. */
  simulateTileError(): void;
  /**
   * Makes the engine settle with every tile of the basemap failed and none
   * loaded, as when the provider is down.
   */
  simulateBasemapUnavailable(): void;
  /**
   * Makes the engine settle with every tile of the tile layer `layerId`
   * requested and none loaded, as when its provider has no imagery for what
   * was asked. A layer that was never set has no tiles, so nothing happens.
   */
  simulateTileLayerFailure(layerId: string): void;
  /**
   * Makes the engine wait, with a tile of the tile layer `layerId` requested
   * and none loaded, for longer than it waits before calling a layer slow, as
   * when its provider is not answering. Resolves once that wait has passed. A
   * layer that was never set has no tiles, so nothing happens.
   */
  simulateTileLayerSlow(layerId: string): Promise<void>;
  /**
   * Makes the engine settle with a tile of the vector layer `layerId` that it
   * could not read in the encoding the source declares, and none loaded, as
   * when the service answers in the other encoding. A layer that was never set
   * has no tiles, so nothing happens.
   */
  simulateTileFormatFailure(layerId: string): void;
  /**
   * Makes the engine load a tile of the tile layer `layerId`, as after a
   * transient failure has passed. A layer that was never set has no tiles, so
   * nothing happens.
   */
  simulateTileLayerRecovery(layerId: string): void;
  /**
   * Makes the engine report a zoom gesture it handles itself (a wheel, a
   * pinch or a double-click) that leaves the view at the normalized `zoom`.
   */
  simulateUserZoom(zoom: number): void;
  /** Makes the engine fail after it has loaded, the way a crashed worker does. */
  simulateFatalError(): void;
  /** Makes the engine report that loading started or finished. */
  simulateLoading(loading: boolean): void;
  /**
   * Makes the engine report a tap on the drawn point `featureId` of the
   * feed layer `layerId`. If no such point is drawn, the tap lands on
   * nothing.
   */
  simulateFeatureClick(layerId: string, featureId: string): void;
  /**
   * Makes the engine report one tap that lands on several drawn features,
   * topmost first (a point, polygon or line each). The same features are what
   * `featuresAt` finds under the pointer afterwards. A feature that is not
   * drawn is not under the tap.
   */
  simulateFeatureHits(
    hits: readonly { readonly layerId: string; readonly featureId: string }[],
  ): void;
  /**
   * Makes the next `toImage` fail, such as a canvas the browser will not
   * read. Optional because some engines cannot fail.
   */
  failNextImage?(): void;
  /**
   * Makes the tiles of the next requested image (one with a size, a pixel
   * ratio or a view) never finish loading, and the adapter give up on them
   * soon. Optional because some engines cannot stall.
   */
  stallNextImageTiles?(): void;
  /**
   * Makes the engine report a pointer going down at a position, as a mouse
   * or pen (`mouse`, the default) or as a finger (`touch`).
   */
  pointerDown(latlng: LatLng, pointer?: "mouse" | "touch"): void;
  /** Makes the engine report the pointer moving to a position. */
  pointerMove(latlng: LatLng, pointer?: "mouse" | "touch"): void;
  /** Makes the engine report the pointer going up at a position. */
  pointerUp(latlng: LatLng, pointer?: "mouse" | "touch"): void;
  /** Describes the data layers the engine draws, lowest first. */
  drawnLayers(): readonly DrawnLayer[];
  /**
   * The opacity the engine draws the layer under `id` with, from 0 to 1: 1
   * for a layer that was given none. For a layer drawn from several engine
   * layers, the opacity they all carry.
   */
  layerOpacity(id: string): number;
  /**
   * Builds an adapter whose `mount` rejects with a `MapEngineError`, for
   * example by hiding WebGL. Optional because some engines cannot fail.
   */
  createFailingMount?(): MapAdapter;
  /**
   * Makes the next `setBasemap` fail to load its style, for example by
   * failing the style request. Optional because some engines cannot fail.
   */
  failNextBasemap?(): void;
}

/**
 * One map adapter under test, with its controls.
 *
 * @beta Part of the `MapAdapter` port, which can still change in a 1.x release.
 */
export interface MapAdapterSubject {
  /** The map adapter under test. */
  readonly adapter: MapAdapter;
  /** How the contract scripts it. */
  readonly controls: MapAdapterControls;
}

const CENTER: LatLng = { lat: -33.9, lng: 18.4 };
const NO_ANIMATION = { animate: false } as const;

/**
 * Runs the shared behavioral suite for a `MapAdapter`. Every test calls
 * `create` for a fresh, unmounted subject, so tests never share state.
 * A real adapter passes the same suite with its own controls.
 *
 * @beta Part of the `MapAdapter` port, which can still change in a 1.x release.
 */
export function runMapAdapterContract(
  name: string,
  create: () => MapAdapterSubject,
): void {
  describe(`MapAdapter contract: ${name}`, () => {
    const live: MapAdapter[] = [];

    afterEach(() => {
      for (const adapter of live.splice(0)) {
        adapter.destroy();
      }
    });

    function mountOptions(
      controls: MapAdapterControls,
      zoom: number,
    ): MapMountOptions {
      return {
        view: { center: CENTER, zoom, bearing: 0 },
        basemap: controls.basemap,
        reducedMotion: true,
      };
    }

    /** Sets a layer's opacity. */
    function fade(adapter: MapAdapter, id: string, opacity: number): void {
      adapter.setLayerOpacity(id, opacity);
    }

    /** Sets the stacking order. */
    function stackLayers(adapter: MapAdapter, ids: readonly string[]): void {
      adapter.setLayerOrder(ids);
    }

    async function mounted(): Promise<
      MapAdapterSubject & { readonly zoom: number }
    > {
      const subject = create();
      live.push(subject.adapter);
      const { adapter, controls } = subject;
      const zoom = Math.floor(
        (controls.basemap.minZoom + controls.basemap.maxZoom) / 2,
      );
      await adapter.mount(controls.host, mountOptions(controls, zoom));
      await controls.settle();
      return { ...subject, zoom };
    }

    it("declares the credits of its engine before it mounts, each with words to show", () => {
      const subject = create();
      live.push(subject.adapter);
      const { credits } = subject.adapter;
      expect(credits.length).toBeGreaterThan(0);
      for (const credit of credits) {
        expect(credit.text.trim()).not.toBe("");
      }
    });

    it("declares the placeholders its engine fills in a tile URL before it mounts, none of them one a query layer fills", () => {
      const subject = create();
      live.push(subject.adapter);
      const { urlPlaceholders } = subject.adapter;
      expect(urlPlaceholders.length).toBeGreaterThan(0);
      expect(new Set(urlPlaceholders).size).toBe(urlPlaceholders.length);
      for (const placeholder of urlPlaceholders) {
        expect(placeholder).toMatch(/^[a-zA-Z0-9_-]+$/);
        expect(QUERY_PLACEHOLDERS).not.toContain(placeholder);
      }
    });

    it("mounts into the host with the requested view and valid zoom limits", async () => {
      const { adapter, zoom } = await mounted();
      const view = adapter.getView();
      expect(view.center.lat).toBeCloseTo(CENTER.lat, 3);
      expect(view.center.lng).toBeCloseTo(CENTER.lng, 3);
      expect(view.zoom).toBeCloseTo(zoom, 3);
      expect(view.bearing).toBe(0);
      expect(adapter.getMinZoom()).toBeLessThan(adapter.getMaxZoom());
    });

    it("reports load once the first frame is ready", async () => {
      const subject = create();
      live.push(subject.adapter);
      let loads = 0;
      subject.adapter.on("load", () => {
        loads += 1;
      });
      await subject.adapter.mount(
        subject.controls.host,
        mountOptions(subject.controls, subject.controls.basemap.minZoom + 2),
      );
      await subject.controls.settle();
      expect(loads).toBeGreaterThanOrEqual(1);
    });

    it("rejects mount with a MapEngineError when the engine cannot start", async () => {
      const { controls } = create();
      if (controls.createFailingMount === undefined) {
        return;
      }
      const failing = controls.createFailingMount();
      live.push(failing);
      await expect(
        failing.mount(controls.host, mountOptions(controls, 3)),
      ).rejects.toBeInstanceOf(MapEngineError);
    });

    it("round-trips a view set with setView", async () => {
      const { adapter, controls, zoom } = await mounted();
      adapter.setView(
        { center: { lat: 10, lng: 20 }, zoom: zoom + 1 },
        NO_ANIMATION,
      );
      await controls.settle();
      const view = adapter.getView();
      expect(view.center.lat).toBeCloseTo(10, 3);
      expect(view.center.lng).toBeCloseTo(20, 3);
      expect(view.zoom).toBeCloseTo(zoom + 1, 3);
    });

    it("keeps the fields a partial setView leaves out", async () => {
      const { adapter, controls, zoom } = await mounted();
      adapter.setView({ zoom: zoom + 1 }, NO_ANIMATION);
      await controls.settle();
      const view = adapter.getView();
      expect(view.center.lat).toBeCloseTo(CENTER.lat, 3);
      expect(view.center.lng).toBeCloseTo(CENTER.lng, 3);
    });

    it("keeps the normalized zoom inside the basemap limits after setView", async () => {
      const { adapter, controls } = await mounted();
      const min = adapter.getMinZoom();
      const max = adapter.getMaxZoom();
      adapter.setView({ zoom: max + 5 }, NO_ANIMATION);
      await controls.settle();
      expect(adapter.getView().zoom).toBeLessThanOrEqual(max);
      expect(adapter.getView().zoom).toBeGreaterThanOrEqual(min);
      adapter.setView({ zoom: min - 5 }, NO_ANIMATION);
      await controls.settle();
      expect(adapter.getView().zoom).toBeGreaterThanOrEqual(min);
      expect(adapter.getView().zoom).toBeLessThanOrEqual(max);
    });

    it("zooms in and out by one level", async () => {
      const { adapter, controls, zoom } = await mounted();
      adapter.zoomIn(NO_ANIMATION);
      await controls.settle();
      expect(adapter.getView().zoom).toBeCloseTo(zoom + 1, 3);
      adapter.zoomOut(NO_ANIMATION);
      adapter.zoomOut(NO_ANIMATION);
      await controls.settle();
      expect(adapter.getView().zoom).toBeCloseTo(zoom - 1, 3);
    });

    it("does not zoom past the maximum or the minimum", async () => {
      const { adapter, controls } = await mounted();
      const min = adapter.getMinZoom();
      const max = adapter.getMaxZoom();
      adapter.setView({ zoom: max }, NO_ANIMATION);
      await controls.settle();
      adapter.zoomIn(NO_ANIMATION);
      await controls.settle();
      expect(adapter.getView().zoom).toBeCloseTo(max, 3);
      adapter.setView({ zoom: min }, NO_ANIMATION);
      await controls.settle();
      adapter.zoomOut(NO_ANIMATION);
      await controls.settle();
      expect(adapter.getView().zoom).toBeCloseTo(min, 3);
    });

    it("pans by screen pixels, positive x right and positive y down", async () => {
      const { adapter, controls } = await mounted();
      const before = adapter.project(adapter.getView().center);
      const center = adapter.getView().center;
      adapter.panBy(100, 50, NO_ANIMATION);
      await controls.settle();
      const after = adapter.project(center);
      expect(after.x).toBeCloseTo(before.x - 100, 0);
      expect(after.y).toBeCloseTo(before.y - 50, 0);
    });

    it("rotates with rotateBy and resetBearing", async () => {
      const { adapter, controls } = await mounted();
      adapter.rotateBy(90, NO_ANIMATION);
      await controls.settle();
      expect(adapter.getView().bearing).toBeCloseTo(90, 3);
      adapter.rotateBy(-180, NO_ANIMATION);
      await controls.settle();
      expect(adapter.getView().bearing).toBeCloseTo(270, 3);
      adapter.resetBearing(NO_ANIMATION);
      await controls.settle();
      expect(adapter.getView().bearing).toBeCloseTo(0, 3);
    });

    it("keeps the bearing in [0, 360)", async () => {
      const { adapter, controls } = await mounted();
      for (const bearing of [-90, 450, 720, -0.5]) {
        adapter.setView({ bearing }, NO_ANIMATION);
        await controls.settle();
        expect(adapter.getView().bearing).toBeGreaterThanOrEqual(0);
        expect(adapter.getView().bearing).toBeLessThan(360);
      }
    });

    it("fits bounds inside the host without passing maxZoom", async () => {
      const { adapter, controls } = await mounted();
      const bounds = { south: -34.1, west: 18.3, north: -33.8, east: 18.7 };
      adapter.fitBounds(bounds, { ...NO_ANIMATION, maxZoom: 12 });
      await controls.settle();
      const view = adapter.getView();
      expect(view.zoom).toBeLessThanOrEqual(12);
      expect(view.center.lat).toBeGreaterThan(bounds.south);
      expect(view.center.lat).toBeLessThan(bounds.north);
      expect(view.center.lng).toBeGreaterThan(bounds.west);
      expect(view.center.lng).toBeLessThan(bounds.east);
      const southWest = adapter.project({
        lat: bounds.south,
        lng: bounds.west,
      });
      const northEast = adapter.project({
        lat: bounds.north,
        lng: bounds.east,
      });
      expect(southWest.x).toBeGreaterThanOrEqual(-1);
      expect(northEast.y).toBeGreaterThanOrEqual(-1);
      expect(northEast.x).toBeLessThanOrEqual(controls.hostSize.width + 1);
      expect(southWest.y).toBeLessThanOrEqual(controls.hostSize.height + 1);
    });

    it("fits a box across the antimeridian the short way", async () => {
      const { adapter, controls } = await mounted();
      // Fiji: 2.2 degrees wide across the line, not 357.8 degrees the long way. The middle, 180.3, is reported as -179.7.
      const bounds = { south: -17.5, west: 179.2, north: -16.5, east: 181.4 };
      adapter.fitBounds(bounds, { ...NO_ANIMATION, maxZoom: 12 });
      await controls.settle();
      const view = adapter.getView();
      expect(view.zoom).toBeGreaterThan(5);
      expect(view.center.lat).toBeCloseTo(-17, 1);
      expect(view.center.lng).toBeCloseTo(-179.7, 1);
      const southWest = adapter.project({
        lat: bounds.south,
        lng: wrapLongitude(179.2),
      });
      const northEast = adapter.project({
        lat: bounds.north,
        lng: wrapLongitude(181.4),
      });
      expect(southWest.x).toBeGreaterThanOrEqual(-1);
      expect(northEast.x).toBeLessThanOrEqual(controls.hostSize.width + 1);
    });

    it("projects the view center to the middle of the host", async () => {
      const { adapter, controls } = await mounted();
      const point = adapter.project(adapter.getView().center);
      expect(Math.abs(point.x - controls.hostSize.width / 2)).toBeLessThan(1);
      expect(Math.abs(point.y - controls.hostSize.height / 2)).toBeLessThan(1);
    });

    it("round-trips positions and pixels through project and unproject within one pixel", async () => {
      const { adapter } = await mounted();
      const position = { lat: CENTER.lat + 0.01, lng: CENTER.lng + 0.01 };
      const projected = adapter.project(position);
      const again = adapter.project(adapter.unproject(projected));
      expect(Math.abs(again.x - projected.x)).toBeLessThan(1);
      expect(Math.abs(again.y - projected.y)).toBeLessThan(1);
      const pixel = { x: 100, y: 120 };
      const back = adapter.project(adapter.unproject(pixel));
      expect(Math.abs(back.x - pixel.x)).toBeLessThan(1);
      expect(Math.abs(back.y - pixel.y)).toBeLessThan(1);
    });

    it("reports positions east of the antimeridian with longitudes inside [-180, 180)", async () => {
      const { adapter, controls } = await mounted();
      adapter.setView({ center: { lat: 0, lng: 179.99 } }, NO_ANIMATION);
      await controls.settle();
      const east = adapter.unproject({
        x: controls.hostSize.width,
        y: controls.hostSize.height / 2,
      });
      expect(east.lng).toBeLessThan(-170);
      expect(east.lng).toBeGreaterThanOrEqual(-180);
      const clicks: LatLng[] = [];
      adapter.on("click", (click) => clicks.push(click.position));
      controls.simulateClick({ lat: 0, lng: 180.005 });
      expect(clicks).toHaveLength(1);
      expect(clicks[0]?.lng).toBeCloseTo(-179.995, 6);
    });

    it("halves meters per pixel with every zoom level, within one percent", async () => {
      const { adapter, controls, zoom } = await mounted();
      const coarse = adapter.metersPerPixel(0);
      adapter.setView({ zoom: zoom + 1 }, NO_ANIMATION);
      await controls.settle();
      const fine = adapter.metersPerPixel(0);
      expect(coarse / fine).toBeGreaterThan(1.98);
      expect(coarse / fine).toBeLessThan(2.02);
    });

    it("measures at the view center latitude when no latitude is given", async () => {
      const { adapter } = await mounted();
      expect(adapter.metersPerPixel()).toBeCloseTo(
        adapter.metersPerPixel(adapter.getView().center.lat),
        6,
      );
      expect(adapter.metersPerPixel(60)).toBeLessThan(
        adapter.metersPerPixel(0),
      );
    });

    it("emits move, zoom and moveEnd when the view changes", async () => {
      const { adapter, controls, zoom } = await mounted();
      const seen: string[] = [];
      adapter.on("move", () => seen.push("move"));
      adapter.on("zoom", () => seen.push("zoom"));
      adapter.on("moveEnd", () => seen.push("moveEnd"));
      adapter.setView(
        { center: { lat: 10, lng: 20 }, zoom: zoom + 1 },
        NO_ANIMATION,
      );
      await controls.settle();
      expect(seen).toContain("move");
      expect(seen).toContain("zoom");
      expect(seen.at(-1)).toBe("moveEnd");
    });

    it("emits rotate when the bearing changes", async () => {
      const { adapter, controls } = await mounted();
      let rotations = 0;
      adapter.on("rotate", () => {
        rotations += 1;
      });
      adapter.rotateBy(30, NO_ANIMATION);
      await controls.settle();
      expect(rotations).toBeGreaterThan(0);
    });

    it("stops calling a handler once it is unsubscribed, and unsubscribing twice is safe", async () => {
      const { adapter, controls, zoom } = await mounted();
      let moves = 0;
      const unsubscribe = adapter.on("move", () => {
        moves += 1;
      });
      adapter.setView({ zoom: zoom + 1 }, NO_ANIMATION);
      await controls.settle();
      const seen = moves;
      expect(seen).toBeGreaterThan(0);
      unsubscribe();
      expect(() => unsubscribe()).not.toThrow();
      adapter.setView({ zoom }, NO_ANIMATION);
      await controls.settle();
      expect(moves).toBe(seen);
    });

    it("emits click with the position, the pixel and a list of features", async () => {
      const { adapter, controls } = await mounted();
      const clicks: MapEvents["click"][] = [];
      adapter.on("click", (event) => clicks.push(event));
      controls.simulateClick({ lat: CENTER.lat + 0.01, lng: CENTER.lng });
      await controls.settle();
      expect(clicks).toHaveLength(1);
      expect(clicks[0]?.position.lat).toBeCloseTo(CENTER.lat + 0.01, 3);
      expect(typeof clicks[0]?.point.x).toBe("number");
      expect(typeof clicks[0]?.point.y).toBe("number");
      expect(Array.isArray(clicks[0]?.features)).toBe(true);
    });

    it("emits loading and tileError, and a tile error is not fatal", async () => {
      const { adapter, controls } = await mounted();
      const loading: boolean[] = [];
      let tileErrors = 0;
      let fatalErrors = 0;
      adapter.on("loading", (state) => loading.push(state));
      adapter.on("tileError", () => {
        tileErrors += 1;
      });
      adapter.on("fatalError", () => {
        fatalErrors += 1;
      });
      controls.simulateLoading(true);
      controls.simulateLoading(false);
      controls.simulateTileError();
      await controls.settle();
      expect(loading).toEqual([true, false]);
      expect(tileErrors).toBe(1);
      expect(fatalErrors).toBe(0);
    });

    it("emits basemapUnavailable once, naming the basemap, when no tile of it loads, and it is not fatal", async () => {
      const { adapter, controls } = await mounted();
      const unavailable: MapEvents["basemapUnavailable"][] = [];
      let fatalErrors = 0;
      adapter.on("basemapUnavailable", (value) => unavailable.push(value));
      adapter.on("fatalError", () => {
        fatalErrors += 1;
      });
      controls.simulateBasemapUnavailable();
      await controls.settle();
      expect(unavailable.map((basemap) => basemap.id)).toEqual([
        controls.basemap.id,
      ]);
      expect(fatalErrors).toBe(0);
    });

    it("emits fatalError, and not tileError, when the engine fails after loading", async () => {
      const { adapter, controls } = await mounted();
      const fatal: MapEvents["fatalError"][] = [];
      let tileErrors = 0;
      adapter.on("fatalError", (error) => fatal.push(error));
      adapter.on("tileError", () => {
        tileErrors += 1;
      });
      controls.simulateFatalError();
      await controls.settle();
      expect(fatal).toHaveLength(1);
      expect(fatal[0]).toBeInstanceOf(MapEngineError);
      expect(fatal[0]?.kind).toBe("stopped");
      expect(tileErrors).toBe(0);
    });

    it("emits userZoom for a zoom gesture, with the new view", async () => {
      const { adapter, controls, zoom } = await mounted();
      const zooms: number[] = [];
      adapter.on("userZoom", (view) => zooms.push(view.zoom));
      controls.simulateUserZoom(zoom + 1);
      await controls.settle();
      expect(zooms.length).toBeGreaterThan(0);
      expect(zooms.at(-1)).toBeCloseTo(zoom + 1, 3);
      expect(adapter.getView().zoom).toBeCloseTo(zoom + 1, 3);
    });

    it("never emits userZoom for a change made in code", async () => {
      const { adapter, controls, zoom } = await mounted();
      let userZooms = 0;
      adapter.on("userZoom", () => {
        userZooms += 1;
      });
      adapter.setView({ zoom: zoom + 1 }, NO_ANIMATION);
      adapter.zoomIn(NO_ANIMATION);
      adapter.zoomOut(NO_ANIMATION);
      adapter.panBy(40, -20, NO_ANIMATION);
      adapter.rotateBy(30, NO_ANIMATION);
      adapter.resetBearing(NO_ANIMATION);
      adapter.fitBounds(
        { south: -34.1, west: 18.3, north: -33.8, east: 18.7 },
        { ...NO_ANIMATION, maxZoom: 12 },
      );
      await adapter.setBasemap(controls.basemap);
      await controls.settle();
      expect(userZooms).toBe(0);
    });

    it("swaps the basemap and keeps valid zoom limits", async () => {
      const { adapter, controls } = await mounted();
      await adapter.setBasemap(controls.basemap);
      await controls.settle();
      expect(adapter.getMinZoom()).toBeLessThan(adapter.getMaxZoom());
    });

    it("keeps the previous basemap when a swap fails, and swaps again afterwards", async () => {
      const { adapter, controls } = await mounted();
      if (controls.failNextBasemap === undefined) {
        return;
      }
      const { basemap } = controls;
      const narrower: BasemapDefinition = {
        ...basemap,
        id: `${basemap.id}-narrower`,
        minZoom: basemap.minZoom + 1,
        maxZoom: basemap.maxZoom - 1,
      };
      let fatalErrors = 0;
      adapter.on("fatalError", () => {
        fatalErrors += 1;
      });
      controls.failNextBasemap();
      await expect(adapter.setBasemap(narrower)).rejects.toBeInstanceOf(
        MapEngineError,
      );
      await controls.settle();
      expect(adapter.getMinZoom()).toBe(basemap.minZoom);
      expect(adapter.getMaxZoom()).toBe(basemap.maxZoom);
      expect(fatalErrors).toBe(0);

      await adapter.setBasemap(narrower);
      await controls.settle();
      expect(adapter.getMinZoom()).toBe(narrower.minZoom);
      expect(adapter.getMaxZoom()).toBe(narrower.maxZoom);
    });

    describe("projection", () => {
      const ANTIPODE: LatLng = { lat: -CENTER.lat, lng: CENTER.lng - 180 };
      const NEAR: LatLng = { lat: CENTER.lat + 1, lng: CENTER.lng + 1 };

      it("sees every place on a flat map, by default", async () => {
        const { adapter } = await mounted();
        expect(adapter.isVisible(CENTER)).toBe(true);
        expect(adapter.isVisible(NEAR)).toBe(true);
        expect(adapter.isVisible(ANTIPODE)).toBe(true);
      });

      it("hides the far side of a globe, and shows the near side", async () => {
        const { adapter, controls } = await mounted();
        adapter.setProjection("globe");
        await controls.settle();
        expect(adapter.isVisible(CENTER)).toBe(true);
        expect(adapter.isVisible(NEAR)).toBe(true);
        expect(adapter.isVisible(ANTIPODE)).toBe(false);
      });

      it("sees every place again when set back to flat", async () => {
        const { adapter, controls } = await mounted();
        adapter.setProjection("globe");
        adapter.setProjection("flat");
        await controls.settle();
        expect(adapter.isVisible(ANTIPODE)).toBe(true);
      });

      it("keeps the chosen shape through a basemap swap", async () => {
        const { adapter, controls } = await mounted();
        adapter.setProjection("globe");
        await adapter.setBasemap(controls.basemap);
        await controls.settle();
        expect(adapter.isVisible(ANTIPODE)).toBe(false);
      });

      it("keeps the view center's ground resolution across the whole globe", async () => {
        const { adapter, controls } = await mounted();
        const flatAtCenter = adapter.metersPerPixel();
        adapter.setProjection("globe");
        await controls.settle();
        expect(adapter.metersPerPixel()).toBeCloseTo(flatAtCenter, 6);
        expect(adapter.metersPerPixel(60)).toBeCloseTo(flatAtCenter, 6);
        expect(adapter.metersPerPixel(0)).toBeCloseTo(flatAtCenter, 6);
      });

      it("mounts as a globe when asked, without the camera or zoom changing", async () => {
        const subject = create();
        live.push(subject.adapter);
        const { adapter, controls } = subject;
        const zoom = controls.basemap.minZoom + 2;
        await adapter.mount(controls.host, {
          ...mountOptions(controls, zoom),
          projection: "globe",
        });
        await controls.settle();
        expect(adapter.isVisible(ANTIPODE)).toBe(false);
        const view = adapter.getView();
        expect(view.zoom).toBeCloseTo(zoom, 3);
        expect(view.bearing).toBe(0);
      });
    });

    it("never throws from the animation, keyboard and focus switches", async () => {
      const { adapter } = await mounted();
      expect(() => {
        adapter.setAnimationEnabled(false);
        adapter.setAnimationEnabled(true);
        adapter.setKeyboardEnabled(false);
        adapter.setKeyboardEnabled(true);
        adapter.focus();
      }).not.toThrow();
    });

    it("can be destroyed twice, and before it is mounted", async () => {
      expect(() => create().adapter.destroy()).not.toThrow();
      const { adapter } = await mounted();
      adapter.destroy();
      expect(() => adapter.destroy()).not.toThrow();
    });

    describe("data layers", () => {
      it("draws a feed layer's points and replaces them on the next call", async () => {
        const { adapter, controls } = await mounted();
        adapter.setFeatureLayer("quakes", [POINT_A, POINT_B]);
        await controls.settle();
        expect(controls.drawnLayers()).toEqual([
          { id: "quakes", kind: "features", count: 2 },
        ]);
        adapter.setFeatureLayer("quakes", [POINT_A]);
        await controls.settle();
        expect(controls.drawnLayers()).toEqual([
          { id: "quakes", kind: "features", count: 1 },
        ]);
      });

      it("reports a tile overlay whose tiles all failed, naming it and its tiles, and raises no general tile error", async () => {
        const { adapter, controls } = await mounted();
        const reports: MapEvents["tileLayerUnavailable"][] = [];
        let tileErrors = 0;
        let fatalErrors = 0;
        adapter.on("tileLayerUnavailable", (report) => reports.push(report));
        adapter.on("tileError", () => {
          tileErrors += 1;
        });
        adapter.on("fatalError", () => {
          fatalErrors += 1;
        });
        adapter.setTileLayer("imagery", TILES);
        await controls.settle();
        controls.simulateTileLayerFailure("imagery");
        await controls.settle();
        expect(reports).toEqual([{ layerId: "imagery", tiles: TILES.tiles }]);
        expect(tileErrors).toBe(0);
        expect(fatalErrors).toBe(0);
      });

      it("reports a tile overlay again for the tiles it was set to next", async () => {
        const { adapter, controls } = await mounted();
        const reports: MapEvents["tileLayerUnavailable"][] = [];
        adapter.on("tileLayerUnavailable", (report) => reports.push(report));
        adapter.setTileLayer("imagery", TILES);
        await controls.settle();
        controls.simulateTileLayerFailure("imagery");
        const next = "https://tiles.test/2026-11-07/{z}/{y}/{x}.jpg";
        adapter.setTileLayer("imagery", { ...TILES, tiles: next });
        await controls.settle();
        controls.simulateTileLayerFailure("imagery");
        await controls.settle();
        expect(reports.map((report) => report.tiles)).toEqual([
          TILES.tiles,
          next,
        ]);
      });

      it("reports nothing for a tile overlay that was removed or never set", async () => {
        const { adapter, controls } = await mounted();
        const reports: MapEvents["tileLayerUnavailable"][] = [];
        adapter.on("tileLayerUnavailable", (report) => reports.push(report));
        adapter.setTileLayer("imagery", TILES);
        adapter.removeLayer("imagery");
        await controls.settle();
        controls.simulateTileLayerFailure("imagery");
        controls.simulateTileLayerFailure("never-set");
        await controls.settle();
        expect(reports).toEqual([]);
      });

      it("reports a tile overlay that is slow, naming it and its tiles, and raises no general tile error or failure", async () => {
        const { adapter, controls } = await mounted();
        const slow: MapEvents["tileLayerSlow"][] = [];
        const unavailable: MapEvents["tileLayerUnavailable"][] = [];
        let tileErrors = 0;
        adapter.on("tileLayerSlow", (report) => slow.push(report));
        adapter.on("tileLayerUnavailable", (report) =>
          unavailable.push(report),
        );
        adapter.on("tileError", () => {
          tileErrors += 1;
        });
        adapter.setTileLayer("imagery", TILES);
        await controls.settle();
        await controls.simulateTileLayerSlow("imagery");
        await controls.settle();
        expect(slow).toEqual([{ layerId: "imagery", tiles: TILES.tiles }]);
        expect(unavailable).toEqual([]);
        expect(tileErrors).toBe(0);
      });

      it("reports a slow tile overlay once for the tiles it was set to", async () => {
        const { adapter, controls } = await mounted();
        const slow: MapEvents["tileLayerSlow"][] = [];
        adapter.on("tileLayerSlow", (report) => slow.push(report));
        adapter.setTileLayer("imagery", TILES);
        await controls.settle();
        await controls.simulateTileLayerSlow("imagery");
        await controls.simulateTileLayerSlow("imagery");
        await controls.settle();
        expect(slow).toHaveLength(1);
      });

      it("reports nothing slow for a tile overlay that was removed or never set", async () => {
        const { adapter, controls } = await mounted();
        const slow: MapEvents["tileLayerSlow"][] = [];
        adapter.on("tileLayerSlow", (report) => slow.push(report));
        adapter.setTileLayer("imagery", TILES);
        adapter.removeLayer("imagery");
        await controls.settle();
        await controls.simulateTileLayerSlow("imagery");
        await controls.simulateTileLayerSlow("never-set");
        await controls.settle();
        expect(slow).toEqual([]);
      });

      describe("a tile overlay that reported slow tiles", () => {
        it("reports once when a tile loads after it, naming the layer and its tiles", async () => {
          const { adapter, controls } = await mounted();
          const recoveries: MapEvents["tileLayerRecovered"][] = [];
          adapter.on("tileLayerRecovered", (report) => recoveries.push(report));
          adapter.setTileLayer("imagery", TILES);
          await controls.settle();
          await controls.simulateTileLayerSlow("imagery");
          await controls.settle();
          expect(recoveries).toEqual([]);
          controls.simulateTileLayerRecovery("imagery");
          controls.simulateTileLayerRecovery("imagery");
          await controls.settle();
          expect(recoveries).toEqual([
            { layerId: "imagery", tiles: TILES.tiles },
          ]);
        });

        it("reports one recovery for a layer that went on to report no tiles", async () => {
          const { adapter, controls } = await mounted();
          const unavailable: MapEvents["tileLayerUnavailable"][] = [];
          const recoveries: MapEvents["tileLayerRecovered"][] = [];
          adapter.on("tileLayerUnavailable", (report) =>
            unavailable.push(report),
          );
          adapter.on("tileLayerRecovered", (report) => recoveries.push(report));
          adapter.setTileLayer("imagery", TILES);
          await controls.settle();
          await controls.simulateTileLayerSlow("imagery");
          controls.simulateTileLayerFailure("imagery");
          await controls.settle();
          expect(unavailable).toEqual([
            { layerId: "imagery", tiles: TILES.tiles },
          ]);
          controls.simulateTileLayerRecovery("imagery");
          controls.simulateTileLayerRecovery("imagery");
          await controls.settle();
          expect(recoveries).toHaveLength(1);
        });
      });

      describe("a tile overlay that reported no tiles", () => {
        async function watched() {
          const { adapter, controls } = await mounted();
          const recoveries: MapEvents["tileLayerRecovered"][] = [];
          adapter.on("tileLayerRecovered", (report) => recoveries.push(report));
          adapter.setTileLayer("imagery", TILES);
          await controls.settle();
          return { adapter, controls, recoveries };
        }

        it("reports once when a tile loads after it, naming the layer and its tiles", async () => {
          const { controls, recoveries } = await watched();
          controls.simulateTileLayerFailure("imagery");
          await controls.settle();
          expect(recoveries).toEqual([]);
          controls.simulateTileLayerRecovery("imagery");
          controls.simulateTileLayerRecovery("imagery");
          await controls.settle();
          expect(recoveries).toEqual([
            { layerId: "imagery", tiles: TILES.tiles },
          ]);
        });

        it("says nothing for a layer that never reported, or that was never set", async () => {
          const { controls, recoveries } = await watched();
          controls.simulateTileLayerRecovery("imagery");
          controls.simulateTileLayerRecovery("never-set");
          await controls.settle();
          expect(recoveries).toEqual([]);
        });

        it("says nothing once the layer is set to other tiles or removed, until it reports again", async () => {
          const { adapter, controls, recoveries } = await watched();
          controls.simulateTileLayerFailure("imagery");
          adapter.setTileLayer("imagery", {
            ...TILES,
            tiles: "https://tiles.test/2026-11-07/{z}/{y}/{x}.jpg",
          });
          await controls.settle();
          controls.simulateTileLayerRecovery("imagery");
          await controls.settle();
          expect(recoveries).toEqual([]);
          controls.simulateTileLayerFailure("imagery");
          adapter.removeLayer("imagery");
          await controls.settle();
          controls.simulateTileLayerRecovery("imagery");
          await controls.settle();
          expect(recoveries).toEqual([]);
        });

        it("still reports the recovery after the map draws it again with the same tiles, as a basemap swap does", async () => {
          const { adapter, controls, recoveries } = await watched();
          controls.simulateTileLayerFailure("imagery");
          await adapter.setBasemap(controls.basemap);
          controls.simulateTileLayerRecovery("imagery");
          await controls.settle();
          expect(recoveries).toEqual([
            { layerId: "imagery", tiles: TILES.tiles },
          ]);
        });

        it("reports once for a failure that repeats after the map drew it again", async () => {
          const { adapter, controls, recoveries } = await watched();
          controls.simulateTileLayerFailure("imagery");
          await adapter.setBasemap(controls.basemap);
          controls.simulateTileLayerFailure("imagery");
          controls.simulateTileLayerRecovery("imagery");
          controls.simulateTileLayerRecovery("imagery");
          await controls.settle();
          expect(recoveries).toHaveLength(1);
        });

        it("reports again for the tiles it is set to next, once they report and load", async () => {
          const { adapter, controls, recoveries } = await watched();
          controls.simulateTileLayerFailure("imagery");
          controls.simulateTileLayerRecovery("imagery");
          await controls.settle();
          const next = "https://tiles.test/2026-11-07/{z}/{y}/{x}.jpg";
          adapter.setTileLayer("imagery", { ...TILES, tiles: next });
          controls.simulateTileLayerFailure("imagery");
          controls.simulateTileLayerRecovery("imagery");
          await controls.settle();
          expect(recoveries.map((report) => report.tiles)).toEqual([
            TILES.tiles,
            next,
          ]);
        });
      });

      it("draws a tile overlay, and draws it again when its tiles change", async () => {
        const { adapter, controls } = await mounted();
        adapter.setTileLayer("imagery", TILES);
        await controls.settle();
        expect(controls.drawnLayers()).toEqual([
          { id: "imagery", kind: "tiles", tiles: TILES.tiles },
        ]);
        adapter.setTileLayer("imagery", {
          ...TILES,
          tiles: "https://tiles.test/2026-11-07/{z}/{y}/{x}.jpg",
        });
        await controls.settle();
        expect(controls.drawnLayers()).toEqual([
          {
            id: "imagery",
            kind: "tiles",
            tiles: "https://tiles.test/2026-11-07/{z}/{y}/{x}.jpg",
          },
        ]);
      });

      it("draws shapes, and removes any layer by id", async () => {
        const { adapter, controls } = await mounted();
        adapter.setShapeLayer("area", SHAPES);
        await controls.settle();
        expect(controls.drawnLayers()).toEqual([
          { id: "area", kind: "shapes", count: 2 },
        ]);
        adapter.removeLayer("area");
        adapter.removeLayer("never-drawn");
        await controls.settle();
        expect(controls.drawnLayers()).toEqual([]);
      });

      describe("setLayerOrder", () => {
        const order = stackLayers;
        const stack = (controls: MapAdapterControls) =>
          controls.drawnLayers().map((layer) => layer.id);

        it("draws layers in the order they were first set, whatever their kind", async () => {
          const { adapter, controls } = await mounted();
          adapter.setFeatureLayer("quakes", [POINT_A]);
          adapter.setShapeLayer("area", SHAPES);
          adapter.setTileLayer("imagery", TILES);
          await controls.settle();
          expect(stack(controls)).toEqual(["quakes", "area", "imagery"]);
        });

        it("draws the named layers bottom first, whatever their kind", async () => {
          const { adapter, controls } = await mounted();
          adapter.setTileLayer("imagery", TILES);
          adapter.setShapeLayer("area", SHAPES);
          adapter.setFeatureLayer("quakes", [POINT_A]);
          order(adapter, ["quakes", "imagery", "area"]);
          await controls.settle();
          expect(stack(controls)).toEqual(["quakes", "imagery", "area"]);
          order(adapter, ["area", "quakes", "imagery"]);
          await controls.settle();
          expect(stack(controls)).toEqual(["area", "quakes", "imagery"]);
        });

        it("ignores an id that is not drawn", async () => {
          const { adapter, controls } = await mounted();
          adapter.setTileLayer("imagery", TILES);
          adapter.setFeatureLayer("quakes", [POINT_A]);
          order(adapter, ["quakes", "never-drawn", "imagery"]);
          await controls.settle();
          expect(stack(controls)).toEqual(["quakes", "imagery"]);
        });

        it("draws a layer the order does not name above the named ones, in the order it was first set", async () => {
          const { adapter, controls } = await mounted();
          adapter.setFeatureLayer("quakes", [POINT_A]);
          adapter.setShapeLayer("area", SHAPES);
          adapter.setTileLayer("imagery", TILES);
          order(adapter, ["imagery"]);
          await controls.settle();
          expect(stack(controls)).toEqual(["imagery", "quakes", "area"]);
          order(adapter, ["quakes"]);
          await controls.settle();
          expect(stack(controls)).toEqual(["quakes", "area", "imagery"]);
        });

        it("keeps a layer's place when it is set again", async () => {
          const { adapter, controls } = await mounted();
          adapter.setTileLayer("imagery", TILES);
          adapter.setFeatureLayer("quakes", [POINT_A]);
          adapter.setTileLayer("imagery", TILES);
          await controls.settle();
          expect(stack(controls)).toEqual(["imagery", "quakes"]);
          order(adapter, ["quakes", "imagery"]);
          adapter.setTileLayer("imagery", {
            ...TILES,
            tiles: "https://tiles.test/2026-11-07/{z}/{y}/{x}.jpg",
          });
          adapter.setFeatureLayer("quakes", [POINT_A, POINT_B]);
          await controls.settle();
          expect(stack(controls)).toEqual(["quakes", "imagery"]);
        });

        it("keeps the order through a basemap swap", async () => {
          const { adapter, controls } = await mounted();
          adapter.setTileLayer("imagery", TILES);
          adapter.setFeatureLayer("quakes", [POINT_A]);
          order(adapter, ["quakes", "imagery"]);
          await adapter.setBasemap(controls.basemap);
          await controls.settle();
          expect(stack(controls)).toEqual(["quakes", "imagery"]);
        });

        it("changes nothing when the same order is set again", async () => {
          const { adapter, controls } = await mounted();
          adapter.setTileLayer("imagery", TILES);
          adapter.setFeatureLayer("quakes", [POINT_A]);
          order(adapter, ["quakes", "imagery"]);
          order(adapter, ["quakes", "imagery"]);
          await controls.settle();
          expect(stack(controls)).toEqual(["quakes", "imagery"]);
        });

        it("removes a layer from the stack with the layer", async () => {
          const { adapter, controls } = await mounted();
          adapter.setTileLayer("imagery", TILES);
          adapter.setFeatureLayer("quakes", [POINT_A]);
          order(adapter, ["quakes", "imagery"]);
          adapter.removeLayer("quakes");
          await controls.settle();
          expect(stack(controls)).toEqual(["imagery"]);
        });
      });

      describe("setLayerOpacity", () => {
        const KINDS: readonly [string, (adapter: MapAdapter) => void][] = [
          ["a feed layer", (a) => a.setFeatureLayer("layer", [POINT_A])],
          ["a tile overlay", (a) => a.setTileLayer("layer", TILES)],
          ["shapes", (a) => a.setShapeLayer("layer", SHAPES)],
          ["styled areas", (a) => a.setStyledShapes("layer", STYLED_AREAS)],
          ["styled lines", (a) => a.setStyledShapes("layer", STYLED_LINES)],
          ["a vector tile layer", (a) => a.setVectorLayer("layer", VECTOR)],
          [
            "a heatmap of points",
            (a) => a.setHeatmapLayer("layer", HEATMAP_POINTS),
          ],
          [
            "a heatmap of vector tiles",
            (a) => a.setHeatmapLayer("layer", HEATMAP_VECTOR),
          ],
        ];

        it("draws a layer opaque until it is given an opacity", async () => {
          const { adapter, controls } = await mounted();
          adapter.setTileLayer("layer", TILES);
          await controls.settle();
          expect(controls.layerOpacity("layer")).toBe(1);
        });

        it.each(KINDS)("makes %s see-through", async (_name, draw) => {
          const { adapter, controls } = await mounted();
          draw(adapter);
          fade(adapter, "layer", 0.4);
          await controls.settle();
          expect(controls.layerOpacity("layer")).toBe(0.4);
          fade(adapter, "layer", 1);
          await controls.settle();
          expect(controls.layerOpacity("layer")).toBe(1);
        });

        it("changes a tile layer's opacity without drawing it again", async () => {
          const { adapter, controls } = await mounted();
          adapter.setTileLayer("layer", TILES);
          await controls.settle();
          const before = controls.drawnLayers();
          fade(adapter, "layer", 0.5);
          await controls.settle();
          expect(controls.drawnLayers()).toEqual(before);
          expect(controls.layerOpacity("layer")).toBe(0.5);
        });

        it("applies to a layer set afterwards under the same id, and when it is set again", async () => {
          const { adapter, controls } = await mounted();
          fade(adapter, "layer", 0.3);
          adapter.setFeatureLayer("layer", [POINT_A]);
          await controls.settle();
          expect(controls.layerOpacity("layer")).toBe(0.3);
          adapter.setFeatureLayer("layer", [POINT_A, POINT_B]);
          await controls.settle();
          expect(controls.layerOpacity("layer")).toBe(0.3);
        });

        it("is allowed before the map is mounted, and the layer is drawn with it when it mounts", async () => {
          const subject = create();
          live.push(subject.adapter);
          const { adapter, controls } = subject;
          adapter.setShapeLayer("layer", SHAPES);
          fade(adapter, "layer", 0.6);
          await adapter.mount(controls.host, mountOptions(controls, 5));
          await controls.settle();
          expect(controls.layerOpacity("layer")).toBe(0.6);
        });

        it("keeps a layer's opacity through a basemap swap, and affects no other layer", async () => {
          const { adapter, controls } = await mounted();
          adapter.setTileLayer("layer", TILES);
          adapter.setStyledShapes("other", STYLED_AREAS);
          fade(adapter, "layer", 0.4);
          await adapter.setBasemap(controls.basemap);
          await controls.settle();
          expect(controls.layerOpacity("layer")).toBe(0.4);
          expect(controls.layerOpacity("other")).toBe(1);
        });

        it("is forgotten with the layer", async () => {
          const { adapter, controls } = await mounted();
          adapter.setTileLayer("layer", TILES);
          fade(adapter, "layer", 0.4);
          adapter.removeLayer("layer");
          adapter.setTileLayer("layer", TILES);
          await controls.settle();
          expect(controls.layerOpacity("layer")).toBe(1);
        });

        it("ignores a layer that is not drawn", async () => {
          const { adapter, controls } = await mounted();
          expect(() => fade(adapter, "never-drawn", 0.4)).not.toThrow();
          await controls.settle();
          expect(controls.drawnLayers()).toEqual([]);
        });
      });

      it("keeps every data layer through a basemap swap", async () => {
        const { adapter, controls } = await mounted();
        adapter.setTileLayer("imagery", TILES);
        adapter.setFeatureLayer("quakes", [POINT_A, POINT_B]);
        await adapter.setBasemap(controls.basemap);
        await controls.settle();
        expect(controls.drawnLayers()).toEqual([
          { id: "imagery", kind: "tiles", tiles: TILES.tiles },
          { id: "quakes", kind: "features", count: 2 },
        ]);
      });

      it("keeps shapes drawn with a dash through a basemap swap and a flat and globe switch", async () => {
        const { adapter, controls } = await mounted();
        adapter.setShapeLayer("area", { ...SHAPES, dash: "dashed" });
        await adapter.setBasemap(controls.basemap);
        adapter.setProjection("globe");
        await controls.settle();
        adapter.setProjection("flat");
        await controls.settle();
        expect(controls.drawnLayers()).toEqual([
          { id: "area", kind: "shapes", count: 2 },
        ]);
      });

      describe("refreshLayer", () => {
        const refresh = (adapter: MapAdapter, id: string) => {
          adapter.refreshLayer(id);
        };

        it("keeps a tile layer drawn as it was, and every other layer with it", async () => {
          const { adapter, controls } = await mounted();
          adapter.setTileLayer("imagery", TILES);
          adapter.setVectorLayer("districts", VECTOR);
          adapter.setFeatureLayer("quakes", [POINT_A]);
          await controls.settle();
          const before = controls.drawnLayers();
          refresh(adapter, "imagery");
          refresh(adapter, "districts");
          await controls.settle();
          expect(controls.drawnLayers()).toEqual(before);
        });

        it("ignores an id that is not drawn and a layer with no tiles", async () => {
          const { adapter, controls } = await mounted();
          adapter.setFeatureLayer("quakes", [POINT_A]);
          await controls.settle();
          const before = controls.drawnLayers();
          expect(() => refresh(adapter, "never-drawn")).not.toThrow();
          expect(() => refresh(adapter, "quakes")).not.toThrow();
          await controls.settle();
          expect(controls.drawnLayers()).toEqual(before);
        });

        it("does not mix up a refreshed tile layer with one set later, and survives a basemap swap", async () => {
          const { adapter, controls } = await mounted();
          adapter.setTileLayer("imagery", TILES);
          refresh(adapter, "imagery");
          await adapter.setBasemap(controls.basemap);
          await controls.settle();
          expect(controls.drawnLayers()).toEqual([
            { id: "imagery", kind: "tiles", tiles: TILES.tiles },
          ]);
        });

        it("is allowed before the map is mounted, and the layer is then drawn when it mounts", async () => {
          const subject = create();
          live.push(subject.adapter);
          const { adapter, controls } = subject;
          adapter.setTileLayer("imagery", TILES);
          expect(() => refresh(adapter, "imagery")).not.toThrow();
          await adapter.mount(controls.host, mountOptions(controls, 5));
          await controls.settle();
          expect(controls.drawnLayers()).toEqual([
            { id: "imagery", kind: "tiles", tiles: TILES.tiles },
          ]);
        });
      });

      it("draws layers set before it was mounted", async () => {
        const subject = create();
        live.push(subject.adapter);
        const { adapter, controls } = subject;
        adapter.setFeatureLayer("quakes", [POINT_A]);
        await adapter.mount(controls.host, mountOptions(controls, 5));
        await controls.settle();
        expect(controls.drawnLayers()).toEqual([
          { id: "quakes", kind: "features", count: 1 },
        ]);
      });

      it("reports a tap on a drawn point, and nothing once its layer is gone", async () => {
        const { adapter, controls } = await mounted();
        const taps: MapFeatureClick[] = [];
        adapter.on("featureClick", (tap) => taps.push(tap));
        adapter.setFeatureLayer("quakes", [POINT_A, POINT_B]);
        await controls.settle();
        controls.simulateFeatureClick("quakes", "b");
        expect(taps).toEqual([
          {
            layerId: "quakes",
            featureId: "b",
            hits: [{ layerId: "quakes", featureId: "b" }],
          },
        ]);
        adapter.removeLayer("quakes");
        await controls.settle();
        controls.simulateFeatureClick("quakes", "b");
        expect(taps).toHaveLength(1);
      });

      it("draws styled polygons and lines, replaces them and removes them", async () => {
        const { adapter, controls } = await mounted();
        adapter.setStyledShapes("regions", STYLED_AREAS);
        adapter.setStyledShapes("routes", STYLED_LINES);
        await controls.settle();
        expect(controls.drawnLayers()).toEqual([
          { id: "regions", kind: "styled", geometry: "area", count: 2 },
          { id: "routes", kind: "styled", geometry: "line", count: 1 },
        ]);
        adapter.setStyledShapes("regions", {
          ...STYLED_AREAS,
          shapes: STYLED_AREAS.shapes.slice(0, 1),
        });
        adapter.removeLayer("routes");
        await controls.settle();
        expect(controls.drawnLayers()).toEqual([
          { id: "regions", kind: "styled", geometry: "area", count: 1 },
        ]);
      });

      it("draws a vector tile layer with its source layers", async () => {
        const { adapter, controls } = await mounted();
        adapter.setVectorLayer("districts", VECTOR);
        await controls.settle();
        expect(controls.drawnLayers()).toEqual([
          {
            id: "districts",
            kind: "vector",
            tiles: VECTOR.source.tiles,
            sourceLayers: ["areas", "borders"],
          },
        ]);
        adapter.removeLayer("districts");
        await controls.settle();
        expect(controls.drawnLayers()).toEqual([]);
      });

      it("draws a vector tile layer whose source declares its encoding, and one that declares none without it", async () => {
        const { adapter, controls } = await mounted();
        adapter.setVectorLayer("plain", VECTOR);
        adapter.setVectorLayer("tiles-mlt", {
          ...VECTOR,
          source: { ...VECTOR_SOURCE, encoding: "mlt" },
        });
        await controls.settle();
        const drawn = controls.drawnLayers();
        expect(drawn.find((layer) => layer.id === "plain")).not.toHaveProperty(
          "encoding",
        );
        expect(drawn.find((layer) => layer.id === "tiles-mlt")).toMatchObject({
          kind: "vector",
          encoding: "mlt",
        });
      });

      it("reports a vector layer whose tiles could not be read, naming it and its tiles, once, and raises no general tile error", async () => {
        const { adapter, controls } = await mounted();
        const reports: MapEvents["tileLayerWrongFormat"][] = [];
        let tileErrors = 0;
        adapter.on("tileLayerWrongFormat", (report) => reports.push(report));
        adapter.on("tileError", () => {
          tileErrors += 1;
        });
        adapter.setVectorLayer("districts", VECTOR);
        await controls.settle();
        controls.simulateTileFormatFailure("districts");
        controls.simulateTileFormatFailure("districts");
        await controls.settle();
        expect(reports).toEqual([
          { layerId: "districts", tiles: VECTOR.source.tiles },
        ]);
        expect(tileErrors).toBe(0);
      });

      it("reports one recovery when a tile of a vector layer loads after its report, and none for a layer that never reported", async () => {
        const { adapter, controls } = await mounted();
        const recoveries: MapEvents["tileLayerRecovered"][] = [];
        adapter.on("tileLayerRecovered", (report) => recoveries.push(report));
        adapter.setVectorLayer("districts", VECTOR);
        adapter.setVectorLayer("quiet", VECTOR);
        await controls.settle();
        controls.simulateTileLayerRecovery("quiet");
        await controls.settle();
        expect(recoveries).toEqual([]);
        controls.simulateTileFormatFailure("districts");
        await controls.settle();
        controls.simulateTileLayerRecovery("districts");
        controls.simulateTileLayerRecovery("districts");
        await controls.settle();
        expect(recoveries).toEqual([
          { layerId: "districts", tiles: VECTOR.source.tiles },
        ]);
      });

      it("reports a vector layer again when it is drawn again, and reports nothing for one that was removed or never set", async () => {
        const { adapter, controls } = await mounted();
        const reports: MapEvents["tileLayerWrongFormat"][] = [];
        adapter.on("tileLayerWrongFormat", (report) => reports.push(report));
        adapter.setVectorLayer("districts", VECTOR);
        await controls.settle();
        controls.simulateTileFormatFailure("districts");
        await controls.settle();
        adapter.setVectorLayer("districts", {
          ...VECTOR,
          source: { ...VECTOR_SOURCE, encoding: "mlt" },
        });
        await controls.settle();
        controls.simulateTileFormatFailure("districts");
        await controls.settle();
        expect(reports).toHaveLength(2);
        adapter.removeLayer("districts");
        await controls.settle();
        controls.simulateTileFormatFailure("districts");
        controls.simulateTileFormatFailure("never-set");
        await controls.settle();
        expect(reports).toHaveLength(2);
      });

      it("draws a heatmap from points or from vector tiles", async () => {
        const { adapter, controls } = await mounted();
        adapter.setHeatmapLayer("density", HEATMAP_POINTS);
        adapter.setHeatmapLayer("tile-density", HEATMAP_VECTOR);
        await controls.settle();
        expect(controls.drawnLayers()).toEqual([
          { id: "density", kind: "heatmap", source: "points", count: 2 },
          { id: "tile-density", kind: "heatmap", source: "vector", count: 0 },
        ]);
        adapter.setHeatmapLayer("density", {
          ...HEATMAP_POINTS,
          style: { ...HEATMAP_POINTS.style, radius: 40 },
        });
        await controls.settle();
        expect(controls.drawnLayers()).toHaveLength(2);
      });

      it("stacks imagery, vector tiles, styled shapes, shapes, heatmaps and points in the order it is given", async () => {
        const { adapter, controls } = await mounted();
        adapter.setFeatureLayer("quakes", [POINT_A]);
        adapter.setHeatmapLayer("density", HEATMAP_POINTS);
        adapter.setShapeLayer("area", SHAPES);
        adapter.setStyledShapes("regions", STYLED_AREAS);
        adapter.setVectorLayer("districts", VECTOR);
        adapter.setTileLayer("imagery", TILES);
        stackLayers(adapter, [
          "imagery",
          "districts",
          "regions",
          "area",
          "density",
          "quakes",
        ]);
        await controls.settle();
        expect(controls.drawnLayers().map((layer) => layer.id)).toEqual([
          "imagery",
          "districts",
          "regions",
          "area",
          "density",
          "quakes",
        ]);
      });

      it("keeps styled, vector and heatmap layers through a basemap swap", async () => {
        const { adapter, controls } = await mounted();
        adapter.setVectorLayer("districts", VECTOR);
        adapter.setStyledShapes("regions", STYLED_AREAS);
        adapter.setHeatmapLayer("density", HEATMAP_POINTS);
        await adapter.setBasemap(controls.basemap);
        await controls.settle();
        expect(controls.drawnLayers().map((layer) => layer.kind)).toEqual([
          "vector",
          "styled",
          "heatmap",
        ]);
      });

      it("reports a tap on a styled polygon like a tap on a point", async () => {
        const { adapter, controls } = await mounted();
        const taps: MapFeatureClick[] = [];
        adapter.on("featureClick", (tap) => taps.push(tap));
        adapter.setStyledShapes("regions", STYLED_AREAS);
        await controls.settle();
        controls.simulateFeatureClick("regions", "south");
        expect(taps.map((tap) => tap.featureId)).toEqual(["south"]);
      });

      it("reports every feature under a tap, topmost first and once each", async () => {
        const { adapter, controls } = await mounted();
        const taps: MapFeatureClick[] = [];
        adapter.on("featureClick", (tap) => taps.push(tap));
        adapter.setFeatureLayer("quakes", [POINT_A, POINT_B]);
        adapter.setStyledShapes("regions", STYLED_AREAS);
        stackLayers(adapter, ["regions", "quakes"]);
        await controls.settle();
        controls.simulateFeatureHits([
          { layerId: "quakes", featureId: "a" },
          { layerId: "regions", featureId: "south" },
          { layerId: "quakes", featureId: "a" },
          { layerId: "regions", featureId: "not-drawn" },
        ]);
        expect(taps).toEqual([
          {
            layerId: "quakes",
            featureId: "a",
            hits: [
              { layerId: "quakes", featureId: "a" },
              { layerId: "regions", featureId: "south" },
            ],
          },
        ]);
      });

      it("finds the features under a pixel, and none where nothing is drawn", async () => {
        const { adapter, controls } = await mounted();
        const center = adapter.project(CENTER);
        expect(adapter.featuresAt(center)).toEqual([]);
        adapter.setFeatureLayer("quakes", [POINT_A]);
        adapter.setStyledShapes("regions", STYLED_AREAS);
        stackLayers(adapter, ["regions", "quakes"]);
        await controls.settle();
        controls.simulateFeatureHits([
          { layerId: "quakes", featureId: "a" },
          { layerId: "regions", featureId: "south" },
        ]);
        expect(adapter.featuresAt(center)).toEqual([
          { layerId: "quakes", featureId: "a" },
          { layerId: "regions", featureId: "south" },
        ]);
        adapter.removeLayer("quakes");
        await controls.settle();
        expect(adapter.featuresAt(center)).toEqual([
          { layerId: "regions", featureId: "south" },
        ]);
      });
    });

    describe("hits after a reorder", () => {
      it("finds the features under a pixel topmost first, whichever layer is on top", async () => {
        const { adapter, controls } = await mounted();
        const center = adapter.project(CENTER);
        adapter.setFeatureLayer("quakes", [POINT_A]);
        adapter.setStyledShapes("regions", STYLED_AREAS);
        stackLayers(adapter, ["quakes", "regions"]);
        await controls.settle();
        controls.simulateFeatureHits([
          { layerId: "regions", featureId: "south" },
          { layerId: "quakes", featureId: "a" },
        ]);
        expect(adapter.featuresAt(center)).toEqual([
          { layerId: "regions", featureId: "south" },
          { layerId: "quakes", featureId: "a" },
        ]);
      });
    });

    describe("view bounds", () => {
      it("reports the box the map shows, around the view center", async () => {
        const { adapter } = await mounted();
        const bounds = adapter.getBounds();
        expect(bounds.west).toBeLessThan(CENTER.lng);
        expect(bounds.east).toBeGreaterThan(CENTER.lng);
        expect(bounds.south).toBeLessThan(CENTER.lat);
        expect(bounds.north).toBeGreaterThan(CENTER.lat);
      });

      it("shrinks as the map zooms in, and follows the center", async () => {
        const { adapter, controls, zoom } = await mounted();
        const wide = adapter.getBounds();
        adapter.setView({ zoom: zoom + 2 }, NO_ANIMATION);
        await controls.settle();
        const tight = adapter.getBounds();
        expect(tight.east - tight.west).toBeLessThan(wide.east - wide.west);
        expect(tight.north - tight.south).toBeLessThan(wide.north - wide.south);
        adapter.setView({ center: { lat: 10, lng: 20 } }, NO_ANIMATION);
        await controls.settle();
        const moved = adapter.getBounds();
        expect(moved.west).toBeLessThan(20);
        expect(moved.east).toBeGreaterThan(20);
      });
    });

    describe("image export", () => {
      it("returns the map as a PNG blob, with credit text when given", async () => {
        const { adapter } = await mounted();
        const plain = await adapter.toImage();
        expect(plain.type).toBe("image/png");
        expect(plain.size).toBeGreaterThan(0);
        const credited = await adapter.toImage({
          attribution: "© Example contributors",
        });
        expect(credited.type).toBe("image/png");
      });

      it("draws the ui's own marks into the image, and still makes a PNG", async () => {
        const { adapter } = await mounted();
        const image = await adapter.toImage({
          attribution: "© Example contributors",
          drawing: {
            color: "#1a73c8",
            halo: "#ffffff",
            marks: [
              {
                kind: "path",
                positions: [
                  CENTER,
                  { lat: -33.95, lng: 18.5 },
                  { lat: -33.85, lng: 18.45 },
                ],
                closed: true,
                fill: true,
                dashed: false,
              },
              { kind: "dot", position: CENTER },
            ],
          },
        });
        expect(image.type).toBe("image/png");
        expect(image.size).toBeGreaterThan(0);
      });

      it("rejects with an export-failed engine error when it cannot produce an image", async () => {
        const { adapter, controls } = await mounted();
        if (controls.failNextImage === undefined) {
          return;
        }
        controls.failNextImage();
        await expect(adapter.toImage()).rejects.toMatchObject({
          name: "MapEngineError",
          kind: "export-failed",
        });
        const again = await adapter.toImage();
        expect(again.type).toBe("image/png");
      });

      it("rejects when the map is not mounted", async () => {
        const subject = create();
        live.push(subject.adapter);
        await expect(subject.adapter.toImage()).rejects.toBeInstanceOf(
          MapEngineError,
        );
      });

      describe("at a requested size and view", () => {
        const BOX = { south: -34.1, west: 18.3, north: -33.8, east: 18.6 };

        /** Counts the camera events the adapter emits until `stop` is called. */
        function countCameraEvents(adapter: MapAdapter): () => number {
          let count = 0;
          const stops = (["move", "moveEnd", "zoom", "rotate"] as const).map(
            (event) =>
              adapter.on(event, () => {
                count += 1;
              }),
          );
          return () => {
            for (const stop of stops) {
              stop();
            }
            return count;
          };
        }

        it("returns a PNG for a size and ratio, a box, and a center and zoom, and leaves the view on screen alone", async () => {
          const { adapter, controls, zoom } = await mounted();
          adapter.setView({ bearing: 25 }, NO_ANIMATION);
          await controls.settle();
          const before = adapter.getView();
          const events = countCameraEvents(adapter);
          const { width, height } = controls.hostSize;
          // Each request, with the size in pixels the image must have: the
          // size times the pixel ratio, or the map on screen's size.
          const requests: readonly (readonly [
            MapImageOptions,
            { readonly width: number; readonly height: number },
          ])[] = [
            [
              { size: { width: 640, height: 480 }, pixelRatio: 2 },
              { width: 1280, height: 960 },
            ],
            [{ view: { bounds: BOX } }, { width, height }],
            // A Fiji-sized box across the antimeridian, in the short form
            // with its east past 180.
            [
              {
                size: { width: 400, height: 300 },
                view: {
                  bounds: {
                    south: -18.2,
                    west: 178.44,
                    north: -16.7,
                    east: 180.1,
                  },
                },
              },
              { width: 400, height: 300 },
            ],
            [
              {
                pixelRatio: 2,
                view: { center: { lat: 10, lng: 20 }, zoom: zoom + 1 },
              },
              { width: width * 2, height: height * 2 },
            ],
            [
              {
                size: { width: 320, height: 200 },
                view: { bounds: BOX },
                attribution: "© Example contributors",
                drawing: {
                  color: "#1a73c8",
                  halo: "#ffffff",
                  marks: [{ kind: "dot", position: CENTER }],
                },
              },
              { width: 320, height: 200 },
            ],
            // A title, a scale bar and a key are drawn into the image and
            // change neither its size nor the view on screen.
            [
              {
                size: { width: 320, height: 200 },
                view: { center: CENTER, zoom },
                title: "A title",
                scaleBar: {
                  units: "metric",
                  messages: new FakeMessageCatalog(),
                },
                legend: {
                  title: "Key",
                  entries: [{ label: "One", color: "#1a73c8" }],
                },
              },
              { width: 320, height: 200 },
            ],
            // A fractional size is drawn as the whole CSS pixels the engine
            // sizes a canvas from, not refused because the product misses.
            [
              { size: { width: 390.4, height: 700.6 }, pixelRatio: 2 },
              { width: 780, height: 1402 },
            ],
          ];
          for (const [request, expected] of requests) {
            const image = await adapter.toImage(request);
            expect(image.type).toBe("image/png");
            expect(await readPngSize(image)).toEqual(expected);
          }
          await controls.settle();
          expect(events()).toBe(0);
          expect(adapter.getView()).toEqual(before);
        });

        it("refuses an image over the size limit with a too-large error before drawing anything", async () => {
          const { adapter, controls } = await mounted();
          const events = countCameraEvents(adapter);
          const huge = adapter.toImage({
            size: { width: MAX_IMAGE_SIDE_PX + 1, height: 100 },
          });
          await expect(huge).rejects.toBeInstanceOf(MapImageExportError);
          await expect(huge).rejects.toMatchObject({
            kind: "too-large",
          });
          await expect(
            adapter.toImage({
              size: { width: 4000, height: 4000 },
              pixelRatio: 2,
            }),
          ).rejects.toMatchObject({ kind: "too-large" });
          await controls.settle();
          expect(events()).toBe(0);
          expect((await adapter.toImage()).type).toBe("image/png");
        });

        it("refuses a size or view that cannot be drawn with an invalid error", async () => {
          const { adapter } = await mounted();
          const invalid = [
            { size: { width: 0, height: 100 } },
            { size: { width: 100, height: Number.NaN } },
            { pixelRatio: -1 },
            { view: { center: CENTER, zoom: Number.NaN } },
            { view: { bounds: { south: 1, west: 0, north: 0, east: 1 } } },
            // The long form of a box across the antimeridian (west past east)
            // is not drawn; the short form, with east past 180, is.
            { view: { bounds: { south: 0, west: 170, north: 1, east: -170 } } },
            // Nor is a view beyond what the flat map can show.
            { view: { center: { lat: 89, lng: 0 }, zoom: 3 } },
            { view: { center: { lat: 0, lng: 190 }, zoom: 3 } },
            // A key color that is not a hex color, with and without a size.
            { legend: { entries: [{ label: "One", color: "red" }] } },
            {
              size: { width: 100, height: 100 },
              legend: { entries: [{ label: "One", color: "#12" }] },
            },
          ];
          for (const request of invalid) {
            await expect(adapter.toImage(request)).rejects.toMatchObject({
              kind: "invalid",
            });
          }
        });

        it("rejects with a timed-out error when the tiles do not finish, and still works afterwards", async () => {
          const { adapter, controls } = await mounted();
          if (controls.stallNextImageTiles === undefined) {
            return;
          }
          const before = adapter.getView();
          controls.stallNextImageTiles();
          await expect(
            adapter.toImage({ view: { bounds: BOX } }),
          ).rejects.toMatchObject({
            kind: "timeout",
          });
          expect(adapter.getView()).toEqual(before);
          const again = await adapter.toImage({ view: { bounds: BOX } });
          expect(again.type).toBe("image/png");
        });

        it("draws the view on screen when a request names only a size, even looking at a pole", async () => {
          const { adapter, controls } = await mounted();
          adapter.setView({ center: { lat: 89, lng: 20 } }, NO_ANIMATION);
          await controls.settle();
          const image = await adapter.toImage({
            size: { width: 200, height: 100 },
          });
          expect(await readPngSize(image)).toEqual({ width: 200, height: 100 });
        });

        it("refuses a box view on a globe as invalid for now, and draws a center and zoom there", async () => {
          const { adapter, controls, zoom } = await mounted();
          adapter.setProjection("globe");
          await controls.settle();
          await expect(
            adapter.toImage({ view: { bounds: BOX } }),
          ).rejects.toMatchObject({ kind: "invalid" });
          const image = await adapter.toImage({
            view: { center: CENTER, zoom },
          });
          expect(image.type).toBe("image/png");
        });

        it("makes every image when several are asked for at once, each at its own size", async () => {
          const { adapter } = await mounted();
          const sizes = [
            { width: 300, height: 200 },
            { width: 500, height: 400 },
            { width: 120, height: 90 },
          ];
          const images = await Promise.all(
            sizes.map((size) =>
              adapter.toImage({ size, view: { bounds: BOX } }),
            ),
          );
          expect(await Promise.all(images.map(readPngSize))).toEqual(sizes);
        });

        it("rejects a requested image when the map is not mounted", async () => {
          const subject = create();
          live.push(subject.adapter);
          await expect(
            subject.adapter.toImage({ size: { width: 100, height: 100 } }),
          ).rejects.toBeInstanceOf(MapEngineError);
        });
      });
    });

    describe("edit handles", () => {
      /** The position `dx` pixels to the right of a position, on screen. */
      function beside(adapter: MapAdapter, at: LatLng, dx: number): LatLng {
        const point = adapter.project(at);
        return adapter.unproject({ x: point.x + dx, y: point.y });
      }

      function record(adapter: MapAdapter) {
        const drags: MapHandleDrag[] = [];
        const hovers: (string | null)[] = [];
        const clicks: LatLng[] = [];
        adapter.on("handleDrag", (drag) => drags.push(drag));
        adapter.on("handleHover", (id) => hovers.push(id));
        adapter.on("click", (click) => clicks.push(click.position));
        return { drags, hovers, clicks };
      }

      const HANDLE: MapEditHandle = {
        id: "v0",
        position: CENTER,
        kind: "vertex",
      };

      it("reports a press on a handle as start, move and end, and never as a click", async () => {
        const { adapter, controls } = await mounted();
        const { drags, clicks } = record(adapter);
        adapter.setEditHandles([HANDLE]);
        const target = beside(adapter, CENTER, 60);
        controls.pointerDown(CENTER);
        controls.pointerMove(beside(adapter, CENTER, 30));
        controls.pointerMove(target);
        controls.pointerUp(target);
        controls.simulateClick(target);
        expect(drags.map((drag) => drag.phase)).toEqual([
          "start",
          "move",
          "move",
          "end",
        ]);
        expect(drags.every((drag) => drag.id === "v0")).toBe(true);
        expect(drags.at(-1)?.moved).toBe(true);
        expect(drags.at(-2)?.position.lng).toBeCloseTo(target.lng, 4);
        expect(clicks).toEqual([]);
      });

      it("reports a press that does not travel as a tap, still without a click", async () => {
        const { adapter, controls } = await mounted();
        const { drags, clicks } = record(adapter);
        adapter.setEditHandles([HANDLE]);
        controls.pointerDown(CENTER);
        controls.pointerUp(CENTER);
        controls.simulateClick(CENTER);
        expect(drags.map((drag) => drag.phase)).toEqual(["start", "end"]);
        expect(drags[1]?.moved).toBe(false);
        expect(clicks).toEqual([]);
      });

      it("lets the next click through after a press on a handle", async () => {
        const { adapter, controls } = await mounted();
        const { clicks } = record(adapter);
        adapter.setEditHandles([HANDLE]);
        controls.pointerDown(CENTER);
        controls.pointerUp(CENTER);
        controls.simulateClick(CENTER);
        controls.pointerDown(beside(adapter, CENTER, 200));
        controls.pointerUp(beside(adapter, CENTER, 200));
        controls.simulateClick(beside(adapter, CENTER, 200));
        expect(clicks).toHaveLength(1);
      });

      it("ignores a press away from every handle", async () => {
        const { adapter, controls } = await mounted();
        const { drags, clicks } = record(adapter);
        adapter.setEditHandles([HANDLE]);
        const away = beside(adapter, CENTER, 100);
        controls.pointerDown(away);
        controls.pointerMove(beside(adapter, CENTER, 140));
        controls.pointerUp(away);
        controls.simulateClick(away);
        expect(drags).toEqual([]);
        expect(clicks).toHaveLength(1);
      });

      it("reaches further for a finger than for a mouse", async () => {
        const { adapter, controls } = await mounted();
        const { drags } = record(adapter);
        adapter.setEditHandles([HANDLE]);
        const near = beside(adapter, CENTER, 18);
        controls.pointerDown(near, "mouse");
        controls.pointerUp(near, "mouse");
        expect(drags).toEqual([]);
        controls.pointerDown(near, "touch");
        controls.pointerUp(near, "touch");
        expect(drags.map((drag) => drag.phase)).toEqual(["start", "end"]);
      });

      it("turns gestures off when the list is emptied", async () => {
        const { adapter, controls } = await mounted();
        const { drags } = record(adapter);
        adapter.setEditHandles([HANDLE]);
        adapter.setEditHandles([]);
        controls.pointerDown(CENTER);
        controls.pointerUp(CENTER);
        expect(drags).toEqual([]);
      });

      it("ignores a handle beyond the horizon of a globe, though a press lands where it would project", async () => {
        const { adapter, controls } = await mounted();
        adapter.setProjection("globe");
        await controls.settle();
        const { drags } = record(adapter);
        const farSide: LatLng = { lat: -CENTER.lat, lng: CENTER.lng - 180 };
        adapter.setEditHandles([{ ...HANDLE, position: farSide }]);
        controls.pointerDown(farSide);
        controls.pointerUp(farSide);
        expect(drags).toEqual([]);
      });

      it("presses a handle across the antimeridian where the overlay draws it", async () => {
        const { adapter, controls } = await mounted();
        adapter.setView({ center: { lat: 0, lng: 179.99 } }, NO_ANIMATION);
        await controls.settle();
        const { drags } = record(adapter);
        adapter.setEditHandles([
          { ...HANDLE, position: { lat: 0, lng: -179.995 } },
        ]);
        // The copy of the world east of the antimeridian, beside the center.
        controls.pointerDown({ lat: 0, lng: 180.005 });
        expect(drags.map((drag) => drag.phase)).toEqual(["start"]);
        controls.pointerUp({ lat: 0, lng: 180.005 });
      });

      it("picks the nearest of two handles", async () => {
        const { adapter, controls } = await mounted();
        const { drags } = record(adapter);
        adapter.setEditHandles([
          HANDLE,
          { id: "v1", position: beside(adapter, CENTER, 16), kind: "vertex" },
        ]);
        controls.pointerDown(beside(adapter, CENTER, 12));
        controls.pointerUp(beside(adapter, CENTER, 12));
        expect(drags[0]?.id).toBe("v1");
      });

      it("carries on a press with the handle it began on when the handles change", async () => {
        const { adapter, controls } = await mounted();
        const { drags } = record(adapter);
        adapter.setEditHandles([HANDLE]);
        controls.pointerDown(CENTER);
        adapter.setEditHandles([]);
        const target = beside(adapter, CENTER, 50);
        controls.pointerMove(target);
        controls.pointerUp(target);
        expect(drags.map((drag) => drag.phase)).toEqual([
          "start",
          "move",
          "end",
        ]);
        expect(drags.every((drag) => drag.id === "v0")).toBe(true);
      });

      it("reports hover for a mouse over a handle and off it again", async () => {
        const { adapter, controls } = await mounted();
        const { hovers } = record(adapter);
        adapter.setEditHandles([HANDLE]);
        controls.pointerMove(beside(adapter, CENTER, 4));
        controls.pointerMove(beside(adapter, CENTER, 6));
        controls.pointerMove(beside(adapter, CENTER, 80));
        expect(hovers).toEqual(["v0", null]);
      });

      it("reports no hover for a finger", async () => {
        const { adapter, controls } = await mounted();
        const { hovers } = record(adapter);
        adapter.setEditHandles([HANDLE]);
        controls.pointerMove(beside(adapter, CENTER, 4), "touch");
        expect(hovers).toEqual([]);
      });

      it("clears the hover when the hovered handle goes", async () => {
        const { adapter, controls } = await mounted();
        const { hovers } = record(adapter);
        adapter.setEditHandles([HANDLE]);
        controls.pointerMove(beside(adapter, CENTER, 2));
        adapter.setEditHandles([]);
        expect(hovers).toEqual(["v0", null]);
      });

      it("keeps the handles through a basemap change", async () => {
        const { adapter, controls } = await mounted();
        const { drags } = record(adapter);
        adapter.setEditHandles([HANDLE]);
        await adapter.setBasemap(controls.basemap);
        await controls.settle();
        controls.pointerDown(CENTER);
        controls.pointerUp(CENTER);
        expect(drags.map((drag) => drag.phase)).toEqual(["start", "end"]);
      });

      it("stops reporting after destroy", async () => {
        const { adapter, controls } = await mounted();
        const { drags } = record(adapter);
        adapter.setEditHandles([HANDLE]);
        adapter.destroy();
        expect(() => {
          adapter.setEditHandles([HANDLE]);
          controls.pointerDown(CENTER);
        }).not.toThrow();
        expect(drags).toEqual([]);
      });
    });
  });
}

const LOOK: MapShapeLook = {
  color: "#0072b2",
  fillOpacity: 0.55,
  pattern: "solid",
  dash: "solid",
  width: 1.5,
};

const STYLED_AREAS: MapStyledShapes = {
  geometry: "area",
  shapes: [
    {
      id: "north",
      geometry: {
        type: "Polygon",
        coordinates: [
          [
            [18.3, -33.8],
            [18.6, -33.8],
            [18.6, -33.7],
            [18.3, -33.8],
          ],
        ],
      },
      look: LOOK,
      label: "North",
    },
    {
      id: "south",
      geometry: {
        type: "Polygon",
        coordinates: [
          [
            [18.3, -34],
            [18.6, -34],
            [18.6, -33.85],
            [18.3, -34],
          ],
        ],
      },
      look: { ...LOOK, color: "#d55e00", pattern: "dots" },
    },
  ],
  labelMinZoom: 3,
};

const STYLED_LINES: MapStyledShapes = {
  geometry: "line",
  shapes: [
    {
      id: "main",
      geometry: {
        type: "LineString",
        coordinates: [
          [18.3, -34],
          [18.6, -33.8],
        ],
      },
      look: { ...LOOK, dash: "dashed", width: 4 },
    },
  ],
};

const VECTOR_SOURCE = {
  tiles: "https://vector.test/{z}/{x}/{y}.pbf",
  minZoom: 0,
  maxZoom: 14,
} as const;

const VECTOR: MapVectorTiles = {
  source: VECTOR_SOURCE,
  minZoom: 2,
  maxZoom: 16,
  layers: [
    {
      sourceLayer: "areas",
      geometry: "area",
      rule: {
        kind: "category",
        field: "kind",
        cases: [{ value: "park", look: LOOK }],
        fallback: { ...LOOK, color: "#e69f00" },
      },
      label: { field: "name", minZoom: 6 },
    },
    {
      sourceLayer: "borders",
      geometry: "line",
      rule: {
        kind: "steps",
        field: "rank",
        steps: [
          { min: 0, look: LOOK },
          { min: 5, look: { ...LOOK, dash: "dashed", width: 3 } },
        ],
      },
      minZoom: 4,
    },
  ],
};

const HEATMAP_STYLE = {
  radius: 20,
  intensity: 1,
  ramp: ["#440154", "#21918c", "#fde725"],
} as const;

const HEATMAP_POINTS: MapHeatmap = {
  source: {
    kind: "points",
    points: [
      { position: CENTER, weight: 3 },
      { position: { lat: -33.95, lng: 18.5 } },
    ],
  },
  style: HEATMAP_STYLE,
};

const HEATMAP_VECTOR: MapHeatmap = {
  source: {
    kind: "vector",
    source: VECTOR_SOURCE,
    sourceLayer: "events",
    weightField: "size",
  },
  style: HEATMAP_STYLE,
};

const POINT_A: MapFeature = {
  id: "a",
  position: CENTER,
  color: "#e69f00",
  radius: 6,
  shape: "circle",
};

const POINT_B: MapFeature = {
  id: "b",
  position: { lat: -33.95, lng: 18.5 },
  color: "#0072b2",
  radius: 9,
  shape: "triangle",
};

const TILES: MapTileOverlay = {
  tiles: "https://tiles.test/2026-11-08/{z}/{y}/{x}.jpg",
  tileSize: 256,
  maxZoom: 9,
};

const SHAPES: MapShapes = {
  color: "#d55e00",
  geometries: [
    {
      type: "Polygon",
      coordinates: [
        [
          [18.3, -34],
          [18.6, -34],
          [18.6, -33.8],
          [18.3, -34],
        ],
      ],
    },
    {
      type: "LineString",
      coordinates: [
        [18.3, -34],
        [18.6, -33.8],
      ],
    },
  ],
};
