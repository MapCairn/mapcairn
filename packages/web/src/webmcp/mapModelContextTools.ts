// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import {
  type BasemapCatalogue,
  coordinateSearchResult,
  createMessageCatalogue,
  EN_GB_CATALOGUE,
  formatArea,
  formatDistance,
  type LatLng,
  measureLineDistance,
  measurePolygonArea,
  type SearchProvider,
  type SearchResult,
  type ThemeChoice,
  type UnitSystem,
} from "@mapcairn/core";
import {
  type ModelContextToolResult,
  registerModelContextTool,
} from "./modelContext";

/** What a measure tool measures: the length of a line or the area of an outline. */
export type MeasureMode = "distance" | "area";

/** The theme choices an agent may set. */
export const THEME_CHOICES: readonly ThemeChoice[] = [
  "system",
  "light",
  "dark",
];

/**
 * Every basemap id an agent may choose: the ones the picker offers, in picker
 * order, so the tool never offers one the interface does not, except a
 * basemap whose licence is non-commercial (`nonCommercial`), because an agent
 * must not accept a provider's licence on a person's behalf.
 */
export function basemapChoices(catalogue: BasemapCatalogue): readonly string[] {
  return catalogue.basemaps
    .filter((basemap) => basemap.nonCommercial !== true)
    .map((basemap) => basemap.id);
}

/**
 * Tool results are read by an agent, not shown in the interface, so they are
 * always in the SDK's English whatever language the interface speaks.
 */
const TOOL_MESSAGES = createMessageCatalogue(
  "en-GB",
  EN_GB_CATALOGUE,
  EN_GB_CATALOGUE,
);

const MIN_POINTS: Readonly<Record<MeasureMode, number>> = {
  distance: 2,
  area: 3,
};

/** Wraps text as a single-block tool result. */
function textResult(text: string): ModelContextToolResult {
  return { content: [{ type: "text", text }] };
}

/** The measured total as text, or null with too few points. */
function describeTotal(
  mode: MeasureMode,
  points: readonly LatLng[],
  units: UnitSystem,
): string | null {
  // The maths takes [longitude, latitude], the reverse of LatLng.
  const positions = points.map((point) => [point.lng, point.lat]);
  if (mode === "distance") {
    const kilometres = measureLineDistance(positions);
    return kilometres === null
      ? null
      : formatDistance(kilometres * 1000, units, TOOL_MESSAGES);
  }
  const squareMetres = measurePolygonArea(positions);
  return squareMetres === null
    ? null
    : formatArea(squareMetres, units, TOOL_MESSAGES);
}

/**
 * The most places one measure tool call may name. Each is a separate lookup,
 * and the search service allows about one request a second.
 */
export const MAX_MEASURE_LOCATIONS = 10;

/**
 * Finds the place a search text names, as the search box does: text that is
 * only coordinates (a pair, a UTM reference or an MGRS reference) is read
 * here and never sent to the search service, which the privacy policy
 * promises; any other text asks the service
 * for its best match.
 * @returns The place, or null when the service finds no match.
 */
export async function findPlace(
  provider: SearchProvider,
  text: string,
): Promise<SearchResult | null> {
  const coordinates = coordinateSearchResult(text, TOOL_MESSAGES);
  if (coordinates !== null) {
    return coordinates;
  }
  const [best] = await provider.search(text, { limit: 1 });
  return best ?? null;
}

/**
 * Finds the best match for each place name (see {@link findPlace}), one
 * after another, so the lookups queue behind each other rather than arriving
 * at the search service together. Stops at the first name with no match, which saves the rest.
 * @returns The matches in the given order, or the first name with no match.
 */
export async function geocodeAll(
  provider: SearchProvider,
  names: readonly string[],
): Promise<
  { readonly found: readonly SearchResult[] } | { readonly missing: string }
> {
  const found: SearchResult[] = [];
  for (const name of names) {
    const best = await findPlace(provider, name);
    if (!best) {
      return { missing: name };
    }
    found.push(best);
  }
  return { found };
}

/**
 * The text a tool input holds under one key, or `undefined` when the input is
 * missing, is not an object or holds something other than text there. A
 * browser agent may not validate the input schema, so every tool reads its
 * input through this.
 */
function textField(input: unknown, key: string): string | undefined {
  if (typeof input !== "object" || input === null) {
    return undefined;
  }
  const value: unknown = Reflect.get(input, key);
  return typeof value === "string" ? value : undefined;
}

/**
 * Runs the search tool. A browser agent may not validate the input schema, so
 * the input is checked here: a query that is not text never reaches the search
 * provider, and the reply says what to give.
 */
export async function runSearch(
  provider: SearchProvider,
  input: unknown,
  flyTo: (result: SearchResult) => void,
): Promise<ModelContextToolResult> {
  const query = textField(input, "query");
  if (query === undefined) {
    return textResult("Give a query as text: a place name or coordinates.");
  }
  const best = await findPlace(provider, query);
  if (!best) {
    return textResult(`No place found for "${query}".`);
  }
  flyTo(best);
  return textResult(`Moved the map to ${best.label}.`);
}

/**
 * Runs a measure tool. The places are checked here as the schema would: a list
 * of text, within the limits, before any lookup starts.
 */
export async function runMeasure(
  provider: SearchProvider,
  mode: MeasureMode,
  input: unknown,
  showMeasurement: (mode: MeasureMode, points: readonly LatLng[]) => void,
  getUnits: () => UnitSystem,
): Promise<ModelContextToolResult> {
  const locations = (input as Partial<MeasureInput> | null | undefined)
    ?.locations;
  if (
    !Array.isArray(locations) ||
    !locations.every((place) => typeof place === "string")
  ) {
    return textResult("Give the places to measure as a list of text.");
  }
  if (locations.length > MAX_MEASURE_LOCATIONS) {
    return textResult(
      `Give at most ${MAX_MEASURE_LOCATIONS} places to measure.`,
    );
  }
  if (locations.length < MIN_POINTS[mode]) {
    return textResult(
      mode === "distance"
        ? "Give at least two places to measure a distance."
        : "Give at least three places to measure an area.",
    );
  }
  const result = await geocodeAll(provider, locations);
  if ("missing" in result) {
    return textResult(`No place found for "${result.missing}".`);
  }
  const points = result.found.map((found) => found.centre);
  showMeasurement(mode, points);
  const labels = result.found.map((found) => found.label);
  const total = describeTotal(mode, points, getUnits()) ?? "";
  return textResult(
    mode === "distance"
      ? `Distance along ${labels.join(" → ")}: ${total}`
      : `Area enclosed by ${labels.join(", ")}: ${total}`,
  );
}

/** Options for {@link registerMapModelContextTools}: the app's own actions. */
export interface MapModelContextToolsOptions {
  /** Looks places up for the search and measure tools. */
  readonly provider: SearchProvider;
  /** The basemaps the interface offers: the tool offers the same. */
  readonly basemaps: BasemapCatalogue;
  /** Moves the map to a search result, as picking it in the search box does. */
  readonly flyTo: (result: SearchResult) => void;
  /** Stores a basemap choice, as the basemap picker does. */
  readonly chooseBasemap: (id: string) => void;
  /** Stores a theme choice, as the settings do. */
  readonly setTheme: (choice: ThemeChoice) => void;
  /** Opens the measure tool showing these points, so the person sees them. */
  readonly showMeasurement: (
    mode: MeasureMode,
    points: readonly LatLng[],
  ) => void;
  /** The units for the measured totals, read when a tool runs. */
  readonly getUnits: () => UnitSystem;
}

interface SearchInput {
  readonly query: string;
}
interface MeasureInput {
  readonly locations: readonly string[];
}

/**
 * Registers the map's actions as WebMCP tools (see `registerModelContextTool`),
 * so an in-browser agent can search for a place, switch the basemap or the
 * theme, and measure along named places, through the same actions as the
 * interface. A no-op where WebMCP is unavailable.
 *
 * @remarks The tools cover search, the basemap, the theme and measuring; no
 *   data layer tool is offered. Coordinates are read in the browser, as in
 *   the search box (see {@link findPlace}). Measuring looks up each place,
 *   then opens the measure tool with those points, so the result is on screen
 *   as well as in the reply.
 */
export function registerMapModelContextTools({
  provider,
  basemaps,
  flyTo,
  chooseBasemap,
  setTheme,
  showMeasurement,
  getUnits,
}: MapModelContextToolsOptions): () => void {
  const removers: (() => void)[] = [];
  removers.push(
    registerModelContextTool<SearchInput>({
      name: "search-map-location",
      description:
        "Search for a place by name and move the map to the best match. Coordinates also work (a decimal or degrees-minutes-seconds pair, a UTM reference or an MGRS reference), and are read locally without a search.",
      inputSchema: {
        type: "object",
        properties: {
          query: {
            type: "string",
            description:
              "Free-text place name to search for, or a latitude and longitude pair.",
          },
        },
        required: ["query"],
        additionalProperties: false,
      },
      execute: (input) => runSearch(provider, input, flyTo),
    }),
  );

  // Offers the basemaps the host's catalogue offers, no others. An agent should
  // not accept a provider's licence on a person's behalf, so `basemapChoices`
  // leaves out one whose licence is non-commercial. The reference host offers
  // none, so choosing one here is what tapping it in the picker does.
  const choices = basemapChoices(basemaps);
  removers.push(
    registerModelContextTool<unknown>({
      name: "set-map-basemap",
      description:
        "Switch the map's basemap. The basemap does not change with the theme.",
      inputSchema: {
        type: "object",
        properties: {
          basemap: {
            type: "string",
            enum: choices,
            description: "A basemap id.",
          },
        },
        required: ["basemap"],
        additionalProperties: false,
      },
      execute: (input) => {
        const basemap = textField(input, "basemap");
        if (basemap === undefined) {
          return textResult("Give a basemap id as text.");
        }
        if (!choices.includes(basemap)) {
          return textResult(`Unknown basemap "${basemap}".`);
        }
        chooseBasemap(basemap);
        return textResult(`Switched the basemap to ${basemap}.`);
      },
    }),
  );

  removers.push(
    registerModelContextTool<unknown>({
      name: "set-app-theme",
      description: "Set the app's colour theme: system, light or dark.",
      inputSchema: {
        type: "object",
        properties: {
          theme: { type: "string", enum: THEME_CHOICES },
        },
        required: ["theme"],
        additionalProperties: false,
      },
      execute: (input) => {
        const theme = textField(input, "theme");
        if (theme === undefined) {
          return textResult("Give a theme as text: system, light or dark.");
        }
        const choice = THEME_CHOICES.find((option) => option === theme);
        if (!choice) {
          return textResult(`Unknown theme "${theme}".`);
        }
        setTheme(choice);
        return textResult(`Switched the theme to ${choice}.`);
      },
    }),
  );

  const measureTool = (mode: MeasureMode) => (input: unknown) =>
    runMeasure(provider, mode, input, showMeasurement, getUnits);

  removers.push(
    registerModelContextTool<MeasureInput>({
      name: "measure-distance",
      description:
        "Measure the distance along named places, in order, and show it on the map.",
      inputSchema: {
        type: "object",
        properties: {
          locations: {
            type: "array",
            items: { type: "string" },
            minItems: MIN_POINTS.distance,
            maxItems: MAX_MEASURE_LOCATIONS,
            description: `Place names or coordinate pairs in path order, from two to ${MAX_MEASURE_LOCATIONS}. Coordinates are read locally without a search.`,
          },
        },
        required: ["locations"],
        additionalProperties: false,
      },
      execute: measureTool("distance"),
    }),
  );

  removers.push(
    registerModelContextTool<MeasureInput>({
      name: "measure-area",
      description:
        "Measure the area enclosed by named places and show it on the map.",
      inputSchema: {
        type: "object",
        properties: {
          locations: {
            type: "array",
            items: { type: "string" },
            minItems: MIN_POINTS.area,
            maxItems: MAX_MEASURE_LOCATIONS,
            description: `Place names or coordinate pairs in outline order, from three to ${MAX_MEASURE_LOCATIONS}. Coordinates are read locally without a search.`,
          },
        },
        required: ["locations"],
        additionalProperties: false,
      },
      execute: measureTool("area"),
    }),
  );

  return () => {
    for (const remove of removers) {
      remove();
    }
  };
}
