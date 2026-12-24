// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import type {
  FillPattern,
  LineDash,
  MarkerShape,
  VectorTileEncoding,
} from "../layers/definition";
import type { AttributionEntry, BasemapDefinition } from "./basemap";
import type { MapEngineError, MapImageExportError } from "./errors";
import type { Bounds, LatLng, PixelPoint, ViewState } from "./geometry";
import type { LayerGeometry } from "./layers";
import type { MessageCatalog } from "./messages";
import type { UnitSystem } from "./settings";

/**
 * The part of an HTML element the map adapters need. A structural subset of
 * `HTMLElement`, so this port names no DOM type.
 *
 * @beta Part of the map adapter port, which can still change in a 1.x release.
 */
export interface MapHostElement {
  /** Moves keyboard focus to the element. `preventScroll` keeps the page from scrolling to it. */
  focus(options?: { preventScroll?: boolean }): void;
  /** The element's size and position in CSS pixels, as the browser reports them. */
  getBoundingClientRect(): {
    readonly width: number;
    readonly height: number;
    readonly left: number;
    readonly top: number;
  };
}

/**
 * The shape the map is drawn in: a flat Web Mercator map, or a globe.
 * @remarks The app's choice always wins: a basemap style that asks for a
 *   different projection is ignored. Zoom, the address hash and the camera
 *   (north-up, no pitch) mean the same in both.
 */
export type MapProjection = "flat" | "globe";

/**
 * Everything the adapter needs when it mounts.
 *
 * @beta Part of the map adapter port, which can still change in a 1.x release.
 */
export interface MapMountOptions {
  /** The view the map starts at. */
  readonly view: ViewState;
  /** The basemap the map starts with. */
  readonly basemap: BasemapDefinition;
  /** When true, the engine's own animation (zoom, fade, fly, inertia) is off. */
  readonly reducedMotion: boolean;
  /** The map's shape, kept through every later basemap swap. Defaults to `"flat"`. */
  readonly projection?: MapProjection;
}

/**
 * Options for moving the view.
 *
 * @beta Part of the map adapter port, which can still change in a 1.x release.
 */
export interface MapMoveOptions {
  /** Defaults to true. Ignored when animation is disabled. */
  readonly animate?: boolean;
}

/**
 * Options for {@link MapAdapter.fitBounds}.
 *
 * @beta Part of the map adapter port, which can still change in a 1.x release.
 */
export interface MapFitOptions extends MapMoveOptions {
  /** Pixels of space to keep clear on each edge. */
  readonly padding?: {
    readonly top: number;
    readonly right: number;
    readonly bottom: number;
    readonly left: number;
  };
  /** Normalized zoom the fit never goes beyond. */
  readonly maxZoom?: number;
}

/**
 * A pointer click on the map.
 */
export interface MapClickEvent {
  /** The position that was clicked or tapped. */
  readonly position: LatLng;
  /** The same place in pixels from the top left of the map host. */
  readonly point: PixelPoint;
  /** Opaque descriptions of the rendered features under the pointer. */
  readonly features?: readonly Readonly<Record<string, unknown>>[];
}

/**
 * One point of a feed layer, with its look already worked out from the
 * layer's style, so the adapter draws without knowing any style rule.
 *
 * @beta Part of the map adapter port, which can still change in a 1.x release.
 */
export interface MapFeature {
  /** Unique among the features of one layer. It names the feature in a tap. */
  readonly id: string;
  /** Where the point is drawn. */
  readonly position: LatLng;
  /** A hex color, such as `#e69f00`. */
  readonly color: string;
  /** Radius in CSS pixels. */
  readonly radius: number;
  /** The marker's shape. */
  readonly shape: MarkerShape;
}

/**
 * Raster tiles drawn over the basemap, such as satellite imagery or a WMS map.
 *
 * @beta Part of the map adapter port, which can still change in a 1.x release.
 */
export interface MapTileOverlay {
  /**
   * The tile URL template. The adapter fills the placeholders it declares in
   * `MapAdapter.urlPlaceholders`, such as the tile's column, row and zoom.
   */
  readonly tiles: string;
  /** The tiles' size in pixels, 256 or 512. */
  readonly tileSize: 256 | 512;
  /** The deepest tile level the service has; the engine scales beyond it. */
  readonly maxZoom: number;
  /**
   * `[west, south, east, north]` in degrees, west less than east. The engine
   * requests no tile that lies wholly outside this box; a tile that straddles
   * an edge is still drawn whole. Without it, every tile of the world is
   * requested.
   */
  readonly bounds?: readonly [number, number, number, number];
}

/**
 * What {@link MapEvents.tileLayerUnavailable} carries.
 */
export interface MapTileLayerUnavailable {
  /** The id the layer was set under with `setTileLayer`. */
  readonly layerId: string;
  /**
   * The {@link MapTileOverlay.tiles} template the failed tiles were drawn
   * from, so a report that arrives after the layer was set again can be told
   * from one for what is on the map now.
   */
  readonly tiles: string;
}

/**
 * What {@link MapEvents.tileLayerSlow} carries: the layer and the tiles it is
 * still waiting for, in the form of {@link MapTileLayerUnavailable} so a report
 * that arrives after the layer was set again can be told from one for what is
 * on the map now.
 */
export type MapTileLayerSlow = MapTileLayerUnavailable;

/**
 * What {@link MapEvents.tileLayerRecovered} carries: the layer and the tiles
 * of the {@link MapTileLayerSlow} or {@link MapTileLayerUnavailable} report it
 * ends, so a recovery for tiles the layer has since moved on from can be told
 * from the current one.
 */
export type MapTileLayerRecovered = MapTileLayerUnavailable;

/**
 * What {@link MapEvents.tileLayerWrongFormat} carries: the vector tile layer
 * and the tiles it was drawn from, so a report that arrives after the layer
 * was set again can be told from one for what is on the map now.
 */
export type MapTileLayerWrongFormat = MapTileLayerUnavailable;

/**
 * Polygons and lines drawn on request, such as an event's affected area.
 *
 * @beta Part of the map adapter port, which can still change in a 1.x release.
 */
export interface MapShapes {
  /** The polygons and lines to draw, in one look. */
  readonly geometries: readonly LayerGeometry[];
  /** A hex color for the lines and a translucent fill. */
  readonly color: string;
  /** The width of lines and outlines, in CSS pixels. Defaults to 2. */
  readonly lineWidth?: number;
  /**
   * How lines and outlines are dashed, a mark beside the color so the shapes
   * read without it. Defaults to `solid`.
   *
   * @beta Added with the page's temporary overlay of shapes.
   */
  readonly dash?: LineDash;
}

/**
 * How one polygon or line is drawn, already worked out from its layer's
 * style. The adapter fills `color` at `fillOpacity` (polygons) or strokes
 * with it (lines), draws a polygon's outline in the palette's ink, hatches
 * with `pattern` in that ink, and dashes with `dash`.
 *
 * @beta Part of the map adapter port, which can still change in a 1.x release.
 */
export interface MapShapeLook {
  /** A hex color, such as `#e69f00`. */
  readonly color: string;
  /** From 0 to 1. Polygons only. */
  readonly fillOpacity: number;
  /** The hatching drawn over a polygon, or `none`. */
  readonly pattern: FillPattern;
  /** How the outline or line is dashed. */
  readonly dash: LineDash;
  /** Line width, or outline width for a polygon, in CSS pixels. */
  readonly width: number;
}

/**
 * One polygon or line of a styled shape layer.
 *
 * @beta Part of the map adapter port, which can still change in a 1.x release.
 */
export interface MapStyledShape {
  /** Unique among the shapes of one layer. */
  readonly id: string;
  /** The polygon or line to draw. */
  readonly geometry: LayerGeometry;
  /** How it is drawn. */
  readonly look: MapShapeLook;
  /** Text drawn on the shape, when the layer has labels and the engine can draw them. */
  readonly label?: string;
}

/**
 * Polygons or lines drawn with a per-shape look, such as a choropleth. A
 * layer draws one kind of geometry; the other kind is ignored. Shapes can be
 * tapped like points.
 *
 * @beta Part of the map adapter port, which can still change in a 1.x release.
 */
export interface MapStyledShapes {
  /** Whether the layer draws polygons (`area`) or lines (`line`). */
  readonly geometry: "area" | "line";
  /** The shapes, each with its own look. */
  readonly shapes: readonly MapStyledShape[];
  /** Labels appear from this normalized zoom. */
  readonly labelMinZoom?: number;
}

/**
 * A source of vector tiles.
 *
 * @beta Part of the map adapter port, which can still change in a 1.x release.
 */
export interface MapVectorSource {
  /** A tile URL template with `{z}`, `{x}` and `{y}`. */
  readonly tiles: string;
  /** The shallowest and deepest tile levels the service has; the engine scales beyond them. */
  readonly minZoom: number;
  /** The deepest tile level the service has; the engine scales beyond it. */
  readonly maxZoom: number;
  /**
   * How the service encodes its tiles, handed to the engine as it is. Without
   * it the tiles are Mapbox Vector Tiles. The adapter decodes nothing itself.
   */
  readonly encoding?: VectorTileEncoding;
}

/**
 * How a vector tile layer picks the look of each of its features from one
 * property. The engine evaluates it, because the features are in the tiles
 * and the ui never sees them.
 *
 * @beta Part of the map adapter port, which can still change in a 1.x release.
 */
export type MapLookRule =
  | { readonly kind: "fixed"; readonly look: MapShapeLook }
  | {
      readonly kind: "category";
      readonly field: string;
      readonly cases: readonly {
        readonly value: string | number;
        readonly look: MapShapeLook;
      }[];
      /** For a value no case names, and for a missing one. */
      readonly fallback: MapShapeLook;
    }
  | {
      readonly kind: "steps";
      readonly field: string;
      /** Ascending. The first look applies to everything below the second minimum, and to a missing value. */
      readonly steps: readonly {
        readonly min: number;
        readonly look: MapShapeLook;
      }[];
    };

/**
 * One layer of a vector tile source, drawn as polygons or lines.
 *
 * @beta Part of the map adapter port, which can still change in a 1.x release.
 */
export interface MapVectorSourceLayer {
  /** The layer's name inside the tiles. */
  readonly sourceLayer: string;
  /** Whether the layer is drawn as polygons (`area`) or lines (`line`). */
  readonly geometry: "area" | "line";
  /** How each feature's look is picked from its properties. */
  readonly rule: MapLookRule;
  /** Visible from and to these normalized zoom levels. */
  readonly minZoom?: number;
  /** The normalized zoom from which this layer is hidden. */
  readonly maxZoom?: number;
  /** Draws the property's value on each feature. */
  readonly label?: { readonly field: string; readonly minZoom?: number };
}

/**
 * A vector tile layer: one source, drawn from one or more of its source layers.
 *
 * @beta Part of the map adapter port, which can still change in a 1.x release.
 */
export interface MapVectorTiles {
  /** Where the tiles come from. */
  readonly source: MapVectorSource;
  /** The layers of the tiles that are drawn, each with its own look. */
  readonly layers: readonly MapVectorSourceLayer[];
  /** Normalized zoom levels the whole layer is visible between. */
  readonly minZoom?: number;
  /** The normalized zoom from which the whole layer is hidden. */
  readonly maxZoom?: number;
}

/**
 * How a heatmap is drawn.
 *
 * @beta Part of the map adapter port, which can still change in a 1.x release.
 */
export interface MapHeatmapStyle {
  /** Pixels each point spreads over. */
  readonly radius: number;
  /** Multiplies every point's weight. */
  readonly intensity: number;
  /** Hex colors from the lowest density to the highest. At least two. */
  readonly ramp: readonly string[];
}

/**
 * What a heatmap is made from: loaded points, or a vector tile source layer of points.
 *
 * @beta Part of the map adapter port, which can still change in a 1.x release.
 */
export type MapHeatmapSource =
  | {
      readonly kind: "points";
      readonly points: readonly {
        readonly position: LatLng;
        /** Defaults to 1. */
        readonly weight?: number;
      }[];
    }
  | {
      readonly kind: "vector";
      readonly source: MapVectorSource;
      readonly sourceLayer: string;
      /** The property that weights each point. Each counts 1 without it. */
      readonly weightField?: string;
      readonly minZoom?: number;
      readonly maxZoom?: number;
    };

/**
 * Point density drawn as a heatmap. It has no tappable features.
 *
 * @beta Part of the map adapter port, which can still change in a 1.x release.
 */
export interface MapHeatmap {
  /** Where the points come from: given points or a vector tile layer. */
  readonly source: MapHeatmapSource;
  /** How the density is drawn. */
  readonly style: MapHeatmapStyle;
}

/** One feature of a data layer under a tap. */
export interface MapFeatureHit {
  /** The id the layer was drawn under. */
  readonly layerId: string;
  /** The id of the feature in that layer. */
  readonly featureId: string;
}

/**
 * A tap or click on a point, polygon or line of a feed layer: the topmost
 * feature, and every feature under the tap (it included), topmost first
 * and listed once each.
 */
export interface MapFeatureClick extends MapFeatureHit {
  /** Every feature found at the tap, topmost first. The first is the one a tap would open. */
  readonly hits: readonly MapFeatureHit[];
}

/**
 * One thing the ui draws over the map itself, in positions, for an image to
 * include. The engine never holds it, so the adapter draws it from this.
 *
 * @beta Part of the map adapter port, which can still change in a 1.x release.
 */
export type MapImageMark =
  | {
      readonly kind: "path";
      readonly positions: readonly LatLng[];
      /** Joins the last position back to the first. */
      readonly closed: boolean;
      /** Fills the inside, translucently. */
      readonly fill: boolean;
      readonly dashed: boolean;
    }
  | { readonly kind: "dot"; readonly position: LatLng };

/**
 * Marks to draw over the map in an image, with the two hex colors they use.
 *
 * @beta Part of the map adapter port, which can still change in a 1.x release.
 */
export interface MapImageDrawing {
  /** The color of lines, fills and dots. */
  readonly color: string;
  /** The color of the outline that separates a mark from the map beneath. */
  readonly halo: string;
  /** The marks to draw, in the order they are drawn. */
  readonly marks: readonly MapImageMark[];
}

/**
 * A scale bar to draw into an image. The adapter works out the distance the
 * bar stands for from the view the image shows, and the words and numbers of
 * its label come from `messages`, so the image reads as the interface does.
 * @beta The way an image is laid out and labeled may change in a minor
 *   release while the project learns what hosts need.
 */
export interface MapImageScaleBar {
  /** Whether the bar is labeled in metric or imperial units. */
  readonly units: UnitSystem;
  /** The catalog the label is written with: its digits, symbols and order. */
  readonly messages: MessageCatalog;
}

/**
 * One line of an image's key.
 * @beta See {@link MapImageScaleBar}.
 */
export interface MapImageLegendEntry {
  /** The words beside the swatch. */
  readonly label: string;
  /** The swatch's color, as a hex color such as `#1a73c8`. */
  readonly color: string;
}

/**
 * A key to draw into an image: what the colors on the map stand for, flat and
 * with no engine in it, so a host builds it from whatever it knows.
 * @beta See {@link MapImageScaleBar}.
 */
export interface MapImageLegend {
  /** A heading above the entries. Nothing is drawn for it when it is omitted or empty. */
  readonly title?: string;
  /** The entries, in the order they are drawn, one to a line. Nothing is drawn when there are none. */
  readonly entries: readonly MapImageLegendEntry[];
}

/**
 * The size of a map, in CSS pixels.
 *
 * @beta Part of the map adapter port, which can still change in a 1.x release.
 */
export interface MapImageSize {
  /** Width in CSS pixels. */
  readonly width: number;
  /** Height in CSS pixels. */
  readonly height: number;
}

/**
 * The area an image shows: a box to fit, or a center and a normalized zoom.
 * Either way the image is north-up.
 *
 * @beta Part of the map adapter port, which can still change in a 1.x release.
 */
export type MapImageView =
  | { readonly bounds: Bounds }
  | { readonly center: LatLng; readonly zoom: number };

/**
 * Options for {@link MapAdapter.toImage}.
 *
 * @beta Part of the map adapter port, which can still change in a 1.x release.
 */
export interface MapImageOptions {
  /**
   * What the ui draws over the map (such as shapes a person has drawn), put
   * into the image above the data layers and below the credit text.
   */
  readonly drawing?: MapImageDrawing;
  /**
   * Credit text drawn along the bottom edge of the image, so a saved image
   * keeps its sources. Nothing is drawn when it is empty or omitted.
   */
  readonly attribution?: string;
  /**
   * A title drawn along the top edge of the image, on one line, shrunk to fit
   * the image's width, so a long title in a narrow image can be too small to
   * read. Nothing is drawn when it is empty or omitted. The title, the key and
   * the scale bar are in the PNG only as pixels, so a host that shows or
   * publishes the saved image should give it a text alternative or a caption.
   * @beta See {@link MapImageScaleBar}.
   */
  readonly title?: string;
  /**
   * A scale bar drawn at the bottom left, above the credit text, for the view
   * the image shows. Nothing is drawn when it is omitted, or when the view has
   * no scale to show.
   * @beta See {@link MapImageScaleBar}.
   */
  readonly scaleBar?: MapImageScaleBar;
  /**
   * A key drawn at the top left, below the title. Its text and swatches shrink
   * together to fit the room between the title and the scale bar, with no
   * smallest size, so a long key in a small image can be too small to read,
   * and a very small image can run out of room for all three. Nothing is
   * drawn when it has no entries. A color that is not a hex color is refused
   * as `invalid`.
   * @beta See {@link MapImageScaleBar}.
   */
  readonly legend?: MapImageLegend;
  /**
   * The size of the map the image shows, in CSS pixels, so labels and symbols
   * are as large against it as on a screen of that size. The image is this
   * many times `pixelRatio` pixels on each side. The size is rounded to whole
   * CSS pixels first, and the image's pixels to whole pixels. Defaults to the
   * size of the map on screen.
   */
  readonly size?: MapImageSize;
  /** Image pixels for each CSS pixel of `size`. Defaults to 1, whatever the device. */
  readonly pixelRatio?: number;
  /**
   * What the image shows. Defaults to where the map on screen is looking, but
   * north-up. It is drawn without moving the map on screen. Latitudes are
   * within the Web Mercator limit and longitudes within -180 to 180; a box has
   * its west below its east, and one across the antimeridian is given in the
   * short form, with its west inside -180 to 180 and its east past 180 (the
   * box of a Fiji-sized view is `west: 178.44`, `east: 180.1`), at most 360
   * degrees past its west. The long form, with its west beyond its east, is
   * `invalid`, and so is a west below -180 or above 180. A very wide box can
   * also be `invalid` from the framing check below. A box the map cannot frame
   * at the requested size (below the basemap's lowest zoom, or one it would
   * have to crop to fit) is `invalid` too, and so is any box on a globe for
   * now (a center and zoom is drawn on either). What `getBounds()` gives for a
   * world-wide view (longitudes beyond -180 and 180, or latitudes beyond the
   * limit) is not an acceptable `bounds`. When a request names only a size or
   * pixel ratio, the view on screen is used, with its latitude clamped to the
   * Web Mercator limit and its longitude wrapped.
   */
  readonly view?: MapImageView;
}

/**
 * What a draggable handle on the map stands for.
 *
 * @beta Part of the map adapter port, which can still change in a 1.x release.
 */
export type MapEditHandleKind = "vertex" | "midpoint" | "radius";

/**
 * A point the person can press and drag, such as the vertex of a shape being
 * edited. The ui draws the handle itself; the adapter only owns the gesture,
 * because only the engine can stop a press from also panning the map.
 *
 * @beta Part of the map adapter port, which can still change in a 1.x release.
 */
export interface MapEditHandle {
  /** Names the handle in `handleDrag` and `handleHover`. Unique among the handles set. */
  readonly id: string;
  /** Where the handle sits on the map. */
  readonly position: LatLng;
  /** What the handle stands for: a `vertex`, the `midpoint` of an edge or a circle's `radius`. */
  readonly kind: MapEditHandleKind;
}

/**
 * One step of a press on an edit handle. A press that starts on a handle
 * never pans the map and never produces a `click`.
 */
export interface MapHandleDrag {
  /** The handle that was pressed, as it was when the press began. */
  readonly id: string;
  /**
   * `start` when the pointer goes down on the handle, `move` while it travels
   * (only once it has left the click tolerance), `end` when it is released,
   * is canceled or is joined by a second finger.
   */
  readonly phase: "start" | "move" | "end";
  /** Where the pointer is, or last was when the press was cut short. */
  readonly position: LatLng;
  /**
   * True once the pointer has traveled beyond the click tolerance since it
   * went down, and on the `end` of a press that was cut short. An `end` with
   * `moved` false is a tap on the handle.
   */
  readonly moved: boolean;
}

/** The events a map adapter emits, with their payloads. */
export interface MapEvents {
  /** A press on an edit handle moved, or started or ended. See {@link MapHandleDrag}. */
  handleDrag: MapHandleDrag;
  /**
   * A mouse or pen moved over an edit handle (its id) or off every handle
   * (null). Not emitted for touch, which has no hover.
   */
  handleHover: string | null;
  /**
   * A tap or click landed on a point, polygon or line of a feed layer. Fires
   * before the `click` for the same tap, with the topmost feature within a
   * finger's reach and every feature found there.
   */
  featureClick: MapFeatureClick;
  /** The view is changing (fires continuously while moving). */
  move: ViewState;
  /** The view stopped changing. */
  moveEnd: ViewState;
  /** The normalized zoom changed. */
  zoom: ViewState;
  /**
   * The person zoomed with a gesture the engine handles itself: a wheel or
   * trackpad, a pinch, or a double-click or double-tap. Fires as the zoom
   * changes, with the new view, as well as `zoom`. A change made in code
   * (`setView`, `zoomIn`, `fitBounds`, `setBasemap` and the rest) never
   * fires it.
   */
  userZoom: ViewState;
  /** The bearing changed. */
  rotate: ViewState;
  /** A click or tap on the map, other than one that ends a press on an edit handle. */
  click: MapClickEvent;
  /**
   * The current basemap's style and its own sources are in. Data layers are
   * not waited for, so their tiles may still be arriving.
   */
  load: undefined;
  /**
   * True while the style or the basemap's own tiles are loading, false once
   * they are in. A data layer's tiles do not count, so a tile of one that never
   * answers cannot keep the map busy.
   */
  loading: boolean;
  /** A tile or style request failed. The map still works. */
  tileError: undefined;
  /**
   * The basemap's own tiles all failed and none loaded, counted from its style
   * loading to the moment the map settled: its provider is down or
   * unreachable (an expired certificate looks like this too). Data layers do
   * not count. It carries the basemap whose style those tiles belong to, so a
   * report that arrives before a mount has resolved, or after another basemap
   * was asked for, still names the right one. It is reported at most once each
   * time a basemap's style loads, and never once any tile of it has loaded.
   */
  basemapUnavailable: BasemapDefinition;
  /**
   * The tiles of a tile data layer all failed and none loaded, counted from
   * the moment the layer's tiles were last set (a new `tiles` template, or a
   * basemap swap drawing the layer again) to the moment the map settled: the
   * provider has none for what was asked, for example a date or time it has
   * not published, or is unreachable. It is reported at most once each time
   * the layer's tiles are set, and never once any tile of it has loaded. The
   * layer's failures raise no general `tileError`: this is the layer's own
   * report, so the ui can say what is wrong with that layer.
   */
  tileLayerUnavailable: MapTileLayerUnavailable;
  /**
   * A tile data layer has had tiles asked for, and none of its tiles has
   * loaded, for longer than the adapter's wait: the provider is slow or not
   * answering. It does not wait for the map to settle, which a tile that never
   * answers prevents. It is emitted at most once for each drawing of the
   * layer (see `tileLayerRecovered` for what a drawing is), only while a tile it asked for is still outstanding, and never
   * once any tile of the layer has loaded. A layer that goes on to report
   * `tileLayerUnavailable` for the same tiles (the tile that held it up was
   * answered with a failure, and the map settled) has both, slow first; the
   * ui shows the later. The layer's failures raise no general `tileError`.
   */
  tileLayerSlow: MapTileLayerSlow;
  /**
   * The engine could not read the tiles of a vector tile data layer in the
   * encoding its source declares (`mvt` by default), and none of them loaded:
   * the service answers in another encoding, for example Mapbox Vector Tiles
   * from a static host to a source that says `mlt`, or the reverse. It is
   * reported when the map settles, at most once each time the layer is drawn,
   * and never once any tile of the layer has loaded. If a tile loads later (the
   * server was fixed), `tileLayerRecovered` follows. The layer's failures raise
   * no general `tileError`, so the ui can say what is wrong with that layer.
   */
  tileLayerWrongFormat: MapTileLayerWrongFormat;
  /**
   * A tile of a tile data layer loaded after the layer reported
   * `tileLayerSlow`, `tileLayerUnavailable` or `tileLayerWrongFormat` for the same tiles, for example
   * once a transient failure has passed and the person pans. It is emitted once
   * for each drawing that reported, when the first tile loads, however many
   * of the two it reported, and never for a layer that has not
   * reported, so a layer that always loaded says nothing. "Each report" is per
   * drawing: setting the layer to new tiles starts the count again, and so
   * does the map drawing it again with the same tiles (a basemap swap), which keeps the report the ui is
   * still showing so the first tile after the redraw ends it. A change of opacity alone draws
   * nothing again and changes nothing.
   */
  tileLayerRecovered: MapTileLayerRecovered;
  /**
   * The engine stopped working after it had loaded (for example its worker
   * failed), so the map can no longer draw. The error's kind is
   * `stopped`. A failed tile or source is a `tileError` instead, and a
   * failed `mount` or `setBasemap` rejects its promise.
   */
  fatalError: MapEngineError;
}

/**
 * The map engine, seen from the ui. The MapLibre adapter implements this in
 * its own module, and nothing outside that module may name an engine class,
 * event or DOM node. The port is the boundary between the ui and the engine,
 * and lets the ui run against an in-memory fake in tests.
 *
 * @remarks Keyboard handling and long-press are implemented once in the ui and
 *   call the methods below. {@link MapAdapter.setKeyboardEnabled} turns the
 *   engine's own key handling off for that reason.
 *
 * A host passes an adapter on, from `createMapLibreMapAdapter` to
 *   `Services.createMapAdapter`, and that is part of the public API. Every
 *   member below is `@beta`: writing an adapter of your own, or calling one,
 *   can need a change in a minor release while more engines and hosts use the
 *   port.
 */
export interface MapAdapter {
  /**
   * The credits for the engine that draws the map, which the interface shows
   * after the basemap's own. Fixed for the adapter's life and available before
   * `mount`.
   *
   * @beta See {@link MapAdapter}.
   */
  readonly credits: readonly AttributionEntry[];
  /**
   * The placeholders the engine fills in a tile URL, by name without the
   * braces. A layer definition's tile URL may use them, and layer validation
   * refuses any other name that has no control or variable. They are fixed for
   * the adapter's life and available before `mount`, and they must not repeat
   * the box edges or `limit`, which a query layer's request fills.
   *
   * @beta See {@link MapAdapter}.
   */
  readonly urlPlaceholders: readonly string[];
  /**
   * Creates the engine inside `host`. Rejects with a `MapEngineError` when the
   * engine cannot start (for example, no WebGL).
   *
   * @beta See {@link MapAdapter}.
   */
  mount(host: MapHostElement, options: MapMountOptions): Promise<void>;
  /**
   * Removes the engine and every listener it added. Safe to call twice.
   *
   * @beta See {@link MapAdapter}.
   */
  destroy(): void;

  /**
   * The view the map shows now. It is updated as the map moves.
   *
   * @beta See {@link MapAdapter}.
   */
  getView(): ViewState;
  /**
   * Moves the map to the parts of the view that are given and keeps the rest. A move may animate unless animation is off.
   *
   * @beta See {@link MapAdapter}.
   */
  setView(view: Partial<ViewState>, options?: MapMoveOptions): void;
  /**
   * Zooms in by one level, toward the center of the map.
   *
   * @beta See {@link MapAdapter}.
   */
  zoomIn(options?: MapMoveOptions): void;
  /**
   * Zooms out by one level, from the center of the map.
   *
   * @beta See {@link MapAdapter}.
   */
  zoomOut(options?: MapMoveOptions): void;
  /**
   * Moves the view by a number of screen pixels (positive x is right, positive y is down).
   *
   * @beta See {@link MapAdapter}.
   */
  panBy(dx: number, dy: number, options?: MapMoveOptions): void;
  /**
   * Rotates by degrees clockwise.
   *
   * @beta See {@link MapAdapter}.
   */
  rotateBy(degrees: number, options?: MapMoveOptions): void;
  /**
   * Sets the bearing to north.
   *
   * @beta See {@link MapAdapter}.
   */
  resetBearing(options?: MapMoveOptions): void;
  /**
   * Moves and zooms so the box fills the map, inside the padding, and not past `maxZoom` when that is given.
   *
   * @beta See {@link MapAdapter}.
   */
  fitBounds(bounds: Bounds, options?: MapFitOptions): void;

  /**
   * Normalized zoom limits of the active basemap.
   *
   * @beta See {@link MapAdapter}.
   */
  getMinZoom(): number;
  /**
   * The deepest normalized zoom the active basemap allows.
   *
   * @beta See {@link MapAdapter}.
   */
  getMaxZoom(): number;

  /**
   * The pixel of a position on the map host. On a flat map the longitude
   * names the copy of the world: 190 is one world east of -170, so the ui
   * picks the copy it draws (`placePoint`, `placePath`).
   *
   * @beta See {@link MapAdapter}.
   */
  project(latlng: LatLng): PixelPoint;
  /**
   * The position under a pixel, with its longitude in [-180, 180).
   *
   * @beta See {@link MapAdapter}.
   */
  unproject(point: PixelPoint): LatLng;
  /**
   * Whether a place is on the side of the map the person can see. Always true
   * on a flat map. On a globe it is false for a place beyond the horizon,
   * where `project` still returns a pixel that must not be drawn.
   *
   * @beta See {@link MapAdapter}.
   */
  isVisible(latlng: LatLng): boolean;
  /**
   * Ground resolution at a latitude (defaults to the view center) at the
   * current zoom. On a globe it is the view center's resolution wherever
   * asked, because the sphere has one scale (`mapMetersPerPixel`).
   *
   * @beta See {@link MapAdapter}.
   */
  metersPerPixel(lat?: number): number;

  /**
   * Swaps the basemap, keeping the view. Resolves once the new basemap's
   * style has loaded. If it cannot load, rejects with a `MapEngineError` and
   * leaves the previous basemap and its zoom limits in place, so the map
   * keeps working.
   *
   * @beta See {@link MapAdapter}.
   */
  setBasemap(basemap: BasemapDefinition): Promise<void>;
  /**
   * Draws the map flat or as a globe. The adapter applies it again after every
   * style load, so a basemap swap keeps it and a style's own request for a
   * different shape is ignored.
   *
   * @beta See {@link MapAdapter}.
   */
  setProjection(projection: MapProjection): void;
  /**
   * Turns every engine animation on or off (reduced motion).
   *
   * @beta See {@link MapAdapter}.
   */
  setAnimationEnabled(enabled: boolean): void;
  /**
   * Turns the engine's own keyboard handling on or off.
   *
   * @beta See {@link MapAdapter}.
   */
  setKeyboardEnabled(enabled: boolean): void;
  /**
   * Moves keyboard focus to the map host.
   *
   * @beta See {@link MapAdapter}.
   */
  focus(): void;

  /**
   * Draws a feed layer's points under `id`, replacing what was drawn under
   * that id. Data layers are drawn above the basemap, in the order they were
   * first set, until `setLayerOrder` says otherwise; setting a
   * layer again keeps its place. They survive `setBasemap`, and may be set
   * before `mount`, which draws them once the map has loaded.
   *
   * @beta See {@link MapAdapter}.
   */
  setFeatureLayer(id: string, features: readonly MapFeature[]): void;
  /**
   * Draws or updates a tile overlay under `id`.
   *
   * @beta See {@link MapAdapter}.
   */
  setTileLayer(id: string, overlay: MapTileOverlay): void;
  /**
   * Draws polygons and lines under `id`, replacing what was drawn under that id.
   *
   * @beta See {@link MapAdapter}.
   */
  setShapeLayer(id: string, shapes: MapShapes): void;
  /**
   * Draws polygons or lines with a look each under `id`, replacing what was
   * drawn under that id. They survive `setBasemap` like the other data layers.
   *
   * @beta See {@link MapAdapter}.
   */
  setStyledShapes(id: string, layer: MapStyledShapes): void;
  /**
   * Draws a vector tile layer under `id`, replacing what was drawn under that
   * id. Its features are not tappable, because the ui never receives them.
   *
   * @beta See {@link MapAdapter}.
   */
  setVectorLayer(id: string, layer: MapVectorTiles): void;
  /**
   * Draws point density as a heatmap under `id`, replacing what was drawn
   * under that id.
   *
   * @beta See {@link MapAdapter}.
   */
  setHeatmapLayer(id: string, heatmap: MapHeatmap): void;
  /**
   * Removes whatever is drawn under `id`. Does nothing for an unknown id.
   *
   * @beta See {@link MapAdapter}.
   */
  removeLayer(id: string): void;
  /**
   * Asks the engine to request again what a tile layer, a vector tile layer or
   * a heatmap of vector tiles shows, for a layer that is drawn under `id`: its
   * tiles are dropped and requested afresh, and the browser is asked to
   * revalidate its own copies, so a change made on the server since shows. The
   * layer keeps its place, source and look. The ui calls it when the page
   * refreshes the layer, and once for a layer first drawn after a refresh. A
   * layer of another kind and an id that is not drawn change nothing.
   *
   * @beta Added with the refresh of one layer.
   */
  refreshLayer(id: string): void;

  /**
   * Sets the stacking order of the data layers in one call: `ids` are the map
   * ids the layer methods above were given, bottom first, so the last id is
   * drawn on top. An id that is not drawn is ignored. A drawn layer that `ids`
   * does not name sits above the named ones, in the order it was first set,
   * which is where the layers the ui itself draws through the shape methods
   * (a route, an overlay) stay.
   * Calling it again with the same list changes nothing, and the order
   * survives setting a layer again and `setBasemap`. Data layers stay below
   * what the ui draws over the map (the selection ring, highlights and drawn
   * shapes), and `featuresAt` stays topmost first. A map id that is drawn from
   * several engine layers keeps them together.
   *
   * @beta Added with the order of layers in a link (`LayersUrlState.enabled`).
   */
  setLayerOrder(ids: readonly string[]): void;

  /**
   * Makes the data layer drawn under `id` see-through, whatever its kind:
   * `opacity` runs from 0 (nothing) to 1 (as drawn), and 1 is where a layer
   * starts. A map id that is drawn from several engine layers is made
   * see-through as one. It costs no request, applies to a layer set later
   * under the same id, survives setting the layer again and `setBasemap`, and
   * is forgotten by `removeLayer`. The selection ring, highlights and drawn
   * shapes are not data layers and are not affected, and neither is the
   * affected area the ui shows for a selected feature, which it draws under
   * its own id.
   *
   * @beta Added with the opacity of every layer kind. It replaces the
   *   `opacity` fields of `MapTileOverlay` and `MapHeatmapStyle`.
   */
  setLayerOpacity(id: string, opacity: number): void;

  /**
   * Every tappable feature of the data layers at a pixel of the map (a
   * fingertip's reach for points and lines, exactly for polygons), topmost
   * first, each listed once. Empty when nothing is there or the map is not
   * ready. The ui calls it for the keyboard route to the list a multi-feature
   * tap opens.
   *
   * @beta See {@link MapAdapter}.
   */
  featuresAt(point: PixelPoint): readonly MapFeatureHit[];
  /**
   * The box of latitudes and longitudes the map shows now, covering a rotated map.
   *
   * @beta See {@link MapAdapter}.
   */
  getBounds(): Bounds;
  /**
   * Draws the map with its data layers as a PNG.
   *
   * With no `size`, `pixelRatio` or `view`, it copies the map as it is on
   * screen and never requests anything the map has not already loaded.
   *
   * With any of them, it draws the requested size and view on a map of its own
   * and leaves the map on screen where it is: no move, no event, no repaint.
   * That map is separate, with its own caches, so it fetches again what its
   * view needs from the providers the map on screen already uses: the style's
   * tile descriptions, sprite sheets and glyph ranges, and the tiles of its
   * view, unless the browser's HTTP cache has them. It adds no source and no
   * origin of its own. It waits for the tiles to load. A request over the size
   * limit is refused before anything is drawn. Requested images are drawn one
   * at a time, each waiting for the ones asked for before it; the queue has no
   * cap and no way for a caller to cancel yet. An export that waits in the
   * queue while the basemap, a data layer or the projection changes fails with
   * `export-failed` ("The map changed while the image was waiting.") rather
   * than mixing the new style with the old view and credits. The CSS size is
   * rounded to whole pixels, and a box must have its west below its east, so
   * one across the antimeridian has its east past 180.
   *
   * Rejects with a `MapEngineError` whose kind is `export-failed` when the
   * engine cannot produce an image, and also while a basemap swap is still
   * loading, so a half-swapped map is never saved. That is checked again just
   * before the pixels are copied, so a swap that is still loading then is
   * caught; one that starts and finishes during the wait is not noticed, and
   * the image shows the basemap the map had when the export started.
   * A requested size or view fails with a {@link MapImageExportError}, which is
   * one of those, when the request is not valid (`invalid`), is too large
   * (`too-large`) or its tiles do not finish loading in time (`timeout`).
   *
   * Known limits: a second map that cannot start (the likeliest cause is
   * memory pressure, on iOS especially) is an `export-failed` error without a
   * `kind`; and a tile that errors (a 404, a 429, a blocked response) still
   * lets the map settle, so the image is saved with a gap and no error.
   *
   * @beta See {@link MapAdapter}.
   */
  toImage(options?: MapImageOptions): Promise<Blob>;

  /**
   * Replaces the handles the person can press and drag. A press within reach
   * of a handle (12 px for a mouse, 22 px for a finger, the nearest wins) is
   * reported as `handleDrag` and does not pan the map or produce a `click`.
   * An empty list turns handle gestures off. Handles belong to the adapter,
   * not to the style, so they survive `setBasemap`. A press already in
   * progress carries on with the handle it began on.
   *
   * @beta See {@link MapAdapter}.
   */
  setEditHandles(handles: readonly MapEditHandle[]): void;

  /**
   * Subscribes to an event. Returns the unsubscribe function.
   *
   * @beta See {@link MapAdapter}.
   */
  on<K extends keyof MapEvents>(
    event: K,
    handler: (payload: MapEvents[K]) => void,
  ): () => void;
}

/**
 * Builds a fresh, unmounted map adapter. The composition root supplies this,
 * so the ui gets an engine without importing one.
 */
export type MapAdapterFactory = () => MapAdapter;
