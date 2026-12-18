// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import {
  createDecoderRegistry,
  createFormatterRegistry,
  createRuntimeLayerCatalogue,
  createStaticLayerCatalogue,
  emptyLayerCatalogue,
  isIdentifiable,
  type LayerCatalogue,
  type LayerDefinition,
  type LayerSource,
  type LayersLoader,
  loadsFeatures,
  type SkippedDefinition,
} from "@mapcairn/core";
import { MapCairnError } from "./MapCairnError";

/** What {@link buildLayers} needs from the mount. */
export interface LayersInput {
  /** The page's layer source, when it wrote one. */
  readonly layerSource: LayerSource | undefined;
  /**
   * The placeholders the map adapter fills in a tile URL, which validation
   * reads. Asked only when the page gave layers to check.
   */
  readonly urlPlaceholders: () => readonly string[];
  /** The catalogue the page's services offer, when they offer one. */
  readonly offered?: LayerCatalogue | undefined;
  /** Hands the mount a problem found after the map is drawing. */
  readonly report: (error: MapCairnError) => void;
}

/** What {@link buildLayers} makes from the `layers` option. */
export interface BuiltLayers {
  /** The catalogue the interface reads, empty when the page gave no layers. */
  readonly catalogue: LayerCatalogue;
  /** Whether the page gave layers, which only the layers tool can turn on. */
  readonly present: boolean;
  /** Stops what the catalogue and the checks on it started. */
  readonly dispose: () => void;
}

function invalid(message: string): never {
  throw new MapCairnError("invalid-option", message);
}

/** Whether a layer asks the layer source for its features or for what a tap found. */
function needsLayerSource(definition: LayerDefinition): boolean {
  return loadsFeatures(definition) || isIdentifiable(definition);
}

function registries({ urlPlaceholders }: LayersInput) {
  return {
    decoders: createDecoderRegistry(),
    formatters: createFormatterRegistry(),
    urlPlaceholders: urlPlaceholders(),
  };
}

function missingSource(
  definitions: readonly LayerDefinition[],
  layerSource: LayerSource | undefined,
): readonly LayerDefinition[] {
  return layerSource === undefined ? definitions.filter(needsLayerSource) : [];
}

function buildStatic(
  definitions: readonly LayerDefinition[],
  input: LayersInput,
): BuiltLayers {
  let catalogue: LayerCatalogue;
  try {
    catalogue = createStaticLayerCatalogue(definitions, registries(input));
  } catch (error) {
    // The static catalogue throws one `Error` that lists every problem.
    return invalid(
      `layers: ${(error as Error).message}\nFix each one, or remove it from layers.`,
    );
  }
  const lacking = missingSource(definitions, input.layerSource);
  if (lacking.length > 0) {
    const ids = lacking.map(({ id }) => id).join(", ");
    invalid(
      `layers: ${ids} need services.layerSource to load their features. Pass services.layerSource, or remove them from layers.`,
    );
  }
  return { catalogue, present: true, dispose: () => {} };
}

function skippedMessage({ id, problems }: SkippedDefinition): MapCairnError {
  const name = id === undefined || id === "" ? "(no id)" : id;
  return new MapCairnError(
    "invalid-option",
    `layers: "${name}" was left out because it is not valid: ${problems.join("; ")}. Fix the definition.`,
  );
}

function isObject(value: unknown): value is object {
  return typeof value === "object" && value !== null;
}

/** The message for a loaded layer that is left out because it needs a layer source the page did not give. */
function lackingSourceMessage(id: string): MapCairnError {
  return new MapCairnError(
    "invalid-option",
    `layers: "${id}" was left out because it needs services.layerSource to load its features. Pass services.layerSource, or remove it from layers.`,
  );
}

/**
 * What a loader returned, less the layers that need a layer source when the
 * page gave none. Each is reported and never reaches the catalogue, so it is
 * not shown only to fail as empty. A payload that is not a list is the
 * catalogue's to judge.
 */
function withoutLacking(
  payload: unknown,
  signal: AbortSignal,
  { layerSource, report }: LayersInput,
): unknown {
  // A map that is gone shows and reports nothing, so a late answer is left alone.
  if (signal.aborted || !Array.isArray(payload) || layerSource !== undefined) {
    return payload;
  }
  return payload.filter((entry) => {
    // An entry with no source is the catalogue's to skip as not valid.
    const candidate = entry as LayerDefinition;
    if (!isObject(entry) || !isObject(candidate.source)) {
      return true;
    }
    if (!needsLayerSource(candidate)) {
      return true;
    }
    report(lackingSourceMessage(String((entry as LayerDefinition).id)));
    return false;
  });
}

/**
 * Runs the page's function, reporting a failure before the catalogue shows it
 * as one. A failure after the map was destroyed, such as the `AbortError` of a
 * cancelled `fetch`, is not reported.
 */
async function loaded(
  load: LayersLoader,
  signal: AbortSignal,
  { report }: LayersInput,
): Promise<readonly LayerDefinition[]> {
  try {
    return await load({ signal });
  } catch (error) {
    if (signal.aborted) {
      throw error;
    }
    const reason = error instanceof Error ? error.message : String(error);
    report(
      new MapCairnError(
        "layers-unavailable",
        `layers: the function could not load the layers (${reason}). Fix it, or pass the definitions as a list.`,
      ),
    );
    throw error;
  }
}

function buildRuntime(load: LayersLoader, input: LayersInput): BuiltLayers {
  const catalogue = createRuntimeLayerCatalogue({
    load: async (signal) =>
      withoutLacking(await loaded(load, signal, input), signal, input),
    options: registries(input),
    onSkipped: (skipped) => {
      for (const entry of skipped) {
        input.report(skippedMessage(entry));
      }
    },
  });
  return { catalogue, present: true, dispose: () => catalogue.dispose() };
}

/**
 * Builds the layer catalogue from the `layers` option: a list goes through
 * the static catalogue, which refuses an invalid definition at once, and a
 * function through the runtime one, which leaves out what is wrong and says
 * so through `report`.
 *
 * @throws MapCairnError for a list that is not usable or that needs a layer
 *   source the page did not give.
 */
export function buildLayers(layers: unknown, input: LayersInput): BuiltLayers {
  if (layers === undefined) {
    // A catalogue the services offer is the host's, so the map never disposes it.
    return {
      catalogue: input.offered ?? emptyLayerCatalogue,
      present: input.offered !== undefined,
      dispose: () => {},
    };
  }
  if (typeof layers === "function") {
    return buildRuntime(layers as LayersLoader, input);
  }
  if (!Array.isArray(layers)) {
    invalid(
      "layers must be a list of layer definitions, or a function that returns one.",
    );
  }
  return buildStatic(layers as readonly LayerDefinition[], input);
}
