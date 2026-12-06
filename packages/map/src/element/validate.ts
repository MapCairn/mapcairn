// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import {
  type BasemapCatalogue,
  BUILT_IN_BASEMAP_CATALOGUE,
  createBasemapCatalogue,
  type LatLng,
  type SearchResult,
  type ThemeChoice,
  type ViewState,
} from "@mapcairn/core";
import type { MapDefaults } from "./defaults";
import { type BuiltLanguages, buildLanguages } from "./languages";
import { MountMapError } from "./MountMapError";
import type { MeasureMode } from "./measureMode";
import { warnOfOptionsWithNowhereToShow } from "./optionWarnings";
import { type MapTool, validateTools } from "./tools";
import type { MapCairnOptions } from "./types";
import { assertHostText } from "./validateHostText";
import { assertTour } from "./validateTour";

/** The view of the whole world a map starts on when it is given none. */
export const WORLD_VIEW: ViewState = Object.freeze({
  center: Object.freeze({ lat: 20, lng: 0 }),
  zoom: 2,
  bearing: 0,
});

const THEMES: readonly ThemeChoice[] = ["light", "dark", "system"];
const MAX_LATITUDE = 90;
/** A view's centre may wrap round the world, so it takes a longitude past 180. */
const MAX_CENTER_LONGITUDE = 360;
/** A measured point is a place on the map, so its longitude is within the world. */
const MAX_POINT_LONGITUDE = 180;
/**
 * How far a bounds edge may run: a box across the antimeridian is also written
 * with `east` past 180, up to a turn past it, or `west` as far below -180.
 */
const MAX_BOUNDS_LONGITUDE = 540;
/** The widest a box can be: once round the world. */
const MAX_BOUNDS_WIDTH = 360;
const FULL_TURN = 360;

/** What a mount works from once its options are known to be usable. */
export interface ValidOptions {
  readonly view: ViewState;
  readonly basemaps: BasemapCatalogue;
  readonly basemapId: string | null;
  readonly label: string | undefined;
  readonly tools: ReadonlySet<MapTool>;
  readonly languages: BuiltLanguages;
  readonly regionId: string | undefined;
  readonly mainLandmark: boolean;
}

/** An id is text with no white space, which is what makes it a valid target of `#id`. */
const ID_PATTERN = /^\S+$/;

function assertRegionId(regionId: unknown): void {
  if (
    regionId !== undefined &&
    (typeof regionId !== "string" || !ID_PATTERN.test(regionId))
  ) {
    invalid("regionId must be text with no spaces, for example 'map'.");
  }
}

function assertMainLandmark(mainLandmark: unknown): void {
  if (mainLandmark !== undefined && typeof mainLandmark !== "boolean") {
    invalid("mainLandmark must be true or false.");
  }
}

/** The members of a message store the map calls, which a page's own object must have. */
const MESSAGE_STORE_MEMBERS = [
  "getState",
  "getInitialState",
  "subscribe",
  "retry",
];

function assertMessageStore(store: unknown): void {
  if (store === undefined) {
    return;
  }
  const given = store as Record<string, unknown> | null;
  const missing = MESSAGE_STORE_MEMBERS.filter(
    (member) => typeof given?.[member] !== "function",
  );
  if (typeof store !== "object" || store === null || missing.length > 0) {
    invalid(
      `messageStore must be a message store made with createMessageStore, which has ${MESSAGE_STORE_MEMBERS.join(", ")}.`,
    );
  }
}

function invalid(message: string): never {
  throw new MountMapError("invalid-option", message);
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

/**
 * Throws a `MountMapError` naming what is wrong with a position, whose
 * longitude may be at most `maxLongitude` either side of zero.
 */
function assertPosition(
  position: unknown,
  name: string,
  maxLongitude: number,
): void {
  const candidate = position as Partial<LatLng> | null | undefined;
  if (
    !candidate ||
    !isFiniteNumber(candidate.lat) ||
    Math.abs(candidate.lat) > MAX_LATITUDE
  ) {
    invalid(`${name}.lat must be a number from -90 to 90.`);
  }
  if (
    !isFiniteNumber(candidate.lng) ||
    Math.abs(candidate.lng) > maxLongitude
  ) {
    invalid(
      `${name}.lng must be a number from -${maxLongitude} to ${maxLongitude}.`,
    );
  }
}

function assertCenter(center: unknown, name: string): void {
  assertPosition(center, `${name}.center`, MAX_CENTER_LONGITUDE);
}

function assertZoom(zoom: unknown, name: string): void {
  if (!isFiniteNumber(zoom)) {
    invalid(`${name}.zoom must be a number.`);
  }
}

function assertBearing(bearing: unknown, name: string): void {
  if (!isFiniteNumber(bearing) || bearing < 0 || bearing >= FULL_TURN) {
    invalid(`${name}.bearing must be a number from 0 to under 360.`);
  }
}

/** Throws a `MountMapError` naming the first thing wrong with a view. */
export function assertView(
  view: unknown,
  name: string,
): asserts view is ViewState {
  const candidate = view as Partial<ViewState> | null | undefined;
  assertCenter(candidate?.center, name);
  assertZoom(candidate?.zoom, name);
  assertBearing(candidate?.bearing, name);
}

/**
 * Throws a `MountMapError` naming the first thing wrong with the fields a
 * partial view holds. A field that is left out is not checked.
 */
export function assertPartialView(view: unknown, name: string): void {
  if (typeof view !== "object" || view === null) {
    invalid(`${name} must be an object such as { zoom: 5 }.`);
  }
  const candidate = view as Partial<ViewState>;
  if ("center" in candidate) {
    assertCenter(candidate.center, name);
  }
  if ("zoom" in candidate) {
    assertZoom(candidate.zoom, name);
  }
  if ("bearing" in candidate) {
    assertBearing(candidate.bearing, name);
  }
}

/**
 * Throws a `MountMapError` unless `enabled` is true or false. An id the map
 * does not offer is not checked here: it is ignored where the layers are.
 */
export function assertLayerEnabled(enabled: unknown): void {
  if (typeof enabled !== "boolean") {
    invalid("enabled must be true or false.");
  }
}

function assertEdge(value: unknown, name: string, max: number): void {
  if (!isFiniteNumber(value) || Math.abs(value) > max) {
    invalid(`${name} must be a number from -${max} to ${max}.`);
  }
}

/**
 * Throws a `MountMapError` unless `result` has a centre and, when it has
 * bounds, bounds whose four edges are numbers in range and whose south edge is
 * not north of the north edge. A box across the antimeridian may be written
 * with its west edge east of its east edge, or with an edge past 180 or -180, as
 * `boundsAroundPoint` writes it; the engine decides what it shows.
 */
export function assertShownResult(result: unknown): void {
  if (typeof result !== "object" || result === null) {
    invalid("result must be an object such as { centre: { lat: 1, lng: 2 } }.");
  }
  const { centre, bounds } = result as Partial<SearchResult>;
  assertPosition(centre, "result.centre", MAX_POINT_LONGITUDE);
  if (bounds === undefined) {
    return;
  }
  if (typeof bounds !== "object" || bounds === null) {
    invalid(
      "result.bounds must be an object such as { south, west, north, east }.",
    );
  }
  assertEdge(bounds.south, "result.bounds.south", MAX_LATITUDE);
  assertEdge(bounds.west, "result.bounds.west", MAX_BOUNDS_LONGITUDE);
  assertEdge(bounds.north, "result.bounds.north", MAX_LATITUDE);
  assertEdge(bounds.east, "result.bounds.east", MAX_BOUNDS_LONGITUDE);
  if (Math.abs(bounds.east - bounds.west) > MAX_BOUNDS_WIDTH) {
    invalid(
      `result.bounds.east and result.bounds.west must be no more than ${MAX_BOUNDS_WIDTH} degrees apart.`,
    );
  }
  if (bounds.south > bounds.north) {
    invalid("result.bounds.south must not be north of result.bounds.north.");
  }
}

const MEASURE_MODES: readonly MeasureMode[] = ["distance", "area"];

/** Throws a `MountMapError` unless `mode` is a measure mode and `points` a list of positions. */
export function assertMeasurement(mode: unknown, points: unknown): void {
  if (!MEASURE_MODES.includes(mode as MeasureMode)) {
    invalid('mode must be "distance" or "area".');
  }
  if (!Array.isArray(points)) {
    invalid("points must be a list of positions such as { lat: 1, lng: 2 }.");
  }
  points.forEach((point, index) => {
    assertPosition(point, `points[${index}]`, MAX_POINT_LONGITUDE);
  });
}

/** Throws a `MountMapError` unless the value is a theme choice. */
export function assertTheme(theme: unknown): asserts theme is ThemeChoice {
  if (!THEMES.includes(theme as ThemeChoice)) {
    invalid('theme must be "light", "dark" or "system".');
  }
}

/** Throws a `MountMapError` unless the id names a basemap of the catalogue. */
export function assertBasemap(catalogue: BasemapCatalogue, id: unknown): void {
  if (typeof id !== "string" || catalogue.get(id) === undefined) {
    const known = catalogue.basemaps.map((basemap) => basemap.id).join(", ");
    invalid(`basemap "${String(id)}" is not offered. Use one of: ${known}.`);
  }
}

function catalogueFor(
  basemaps: MapCairnOptions["basemaps"],
  offered: BasemapCatalogue | undefined,
): BasemapCatalogue {
  if (basemaps === undefined) {
    return offered ?? BUILT_IN_BASEMAP_CATALOGUE;
  }
  try {
    return createBasemapCatalogue(basemaps);
  } catch (error) {
    return invalid(
      `basemaps: ${error instanceof Error ? error.message : String(error)}`,
    );
  }
}

/** How a page stops its services from offering each catalogue. */
const WITHOUT_CATALOGUE = {
  basemaps: "leave services.basemaps out",
  layers: "pass emptyLayerCatalogue as services.layers",
  languages: "leave services.languages out",
} as const;

/**
 * Throws a `MountMapError` when the page gives as plain data what its services
 * already offer as a catalogue, because neither can be chosen for it.
 */
function assertGivenOnce(
  options: MapCairnOptions,
  offered: ReturnType<MapDefaults["offeredBy"]>,
): void {
  for (const [name, without] of Object.entries(WITHOUT_CATALOGUE)) {
    const option = name as keyof typeof WITHOUT_CATALOGUE;
    if (options[option] !== undefined && offered[option] !== undefined) {
      invalid(
        `${option} is given twice: as plain data and as a catalogue in services.${option}. Remove ${option}, or ${without}.`,
      );
    }
  }
}

/**
 * Checks the options and fills in what was left out.
 *
 * @throws MountMapError naming the option and how to fix it.
 */
export function validateOptions(
  options: MapCairnOptions,
  offered: ReturnType<MapDefaults["offeredBy"]> = {},
): ValidOptions {
  if (typeof options !== "object" || options === null) {
    invalid("The options must be an object, or left out.");
  }
  assertGivenOnce(options, offered);
  const view = options.view ?? WORLD_VIEW;
  assertView(view, "view");
  assertTheme(options.theme ?? "system");
  if (options.label !== undefined && typeof options.label !== "string") {
    invalid("label must be text.");
  }
  assertHostText(options);
  assertTour(options.tour);
  assertRegionId(options.regionId);
  assertMainLandmark(options.mainLandmark);
  assertMessageStore(options.messageStore);
  const basemaps = catalogueFor(options.basemaps, offered.basemaps);
  if (options.basemap !== undefined) {
    assertBasemap(basemaps, options.basemap);
  }
  const tools = validateTools(options.tools, options.services ?? {});
  warnOfOptionsWithNowhereToShow(options, tools);
  return {
    view,
    basemaps,
    basemapId: options.basemap ?? null,
    label: options.label === "" ? undefined : options.label,
    tools,
    languages: buildLanguages(
      options.languages,
      options.language,
      offered.languages,
    ),
    regionId: options.regionId,
    mainLandmark: options.mainLandmark ?? false,
  };
}
