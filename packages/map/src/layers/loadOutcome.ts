// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import {
  announceLayerCapped,
  announceLayerEmpty,
  announceLayerError,
  announceLayerLoaded,
  announceLayerOffline,
  isQueryLayer,
  LayerError,
  type LayerFeature,
  type LayerLoadResult,
  type LayerSource,
  type Message,
  textOrMessage,
} from "@mapcairn/core";
import type { AnnouncePriority } from "../ui/LiveRegion";
import { errorKind, type LayerStatus } from "./layerStatus";
import type { LoadableLayer, WantedLoad } from "./loadRequests";

/** What a layer shows once a load has settled. */
export interface LoadResult {
  readonly status: LayerStatus;
  readonly features: readonly LayerFeature[];
}

/** What a settled load says aloud, so a query layer can say each of them once. */
export type SpokenState = "ready" | "capped" | "empty" | "error";

/** A line for the live region, and the state of the layer it describes. */
export interface Spoken {
  readonly state: SpokenState;
  readonly message: Message;
  readonly priority: AnnouncePriority;
}

/** A settled load: what the layer shows, and what is said about it. */
export interface LoadOutcome {
  readonly result: LoadResult;
  readonly spoken: Spoken;
}

/** What a developer is told whose source resolves to a list. */
const BARE_LIST =
  "A LayerSource load must resolve to { features, truncated? }, not a list.";

/**
 * The features a layer draws: a query layer draws at most `maxFeatures` of
 * what came back, and is capped when more than that came back or the source
 * says more exist.
 */
function drawn(
  definition: LoadableLayer,
  loaded: readonly LayerFeature[],
  truncated: boolean,
): { readonly features: readonly LayerFeature[]; readonly capped: boolean } {
  if (!isQueryLayer(definition)) {
    return { features: loaded, capped: false };
  }
  const { maxFeatures } = definition.source;
  return {
    features: loaded.slice(0, maxFeatures),
    capped: truncated || loaded.length > maxFeatures,
  };
}

/** The outcome of a load that returned features, saying so when a query layer drew only the first. */
export function outcomeOfFeatures(
  definition: LoadableLayer,
  loaded: LayerLoadResult,
  now: number,
): LoadOutcome {
  if (Array.isArray(loaded)) {
    // The map only says that the layer failed, so the reason goes to the console.
    console.error(BARE_LIST);
    throw new LayerError("invalid", BARE_LIST);
  }
  const { features: all, truncated = false } = loaded;
  const { features, capped } = drawn(definition, all, truncated);
  return {
    result: {
      status: {
        kind: "ready",
        count: features.length,
        updatedAt: now,
        ...(capped ? { capped: true } : {}),
      },
      features,
    },
    spoken: {
      state: capped ? "capped" : "ready",
      message: capped
        ? announceLayerCapped(textOrMessage(definition.name), features.length)
        : announceLayerLoaded(textOrMessage(definition.name), features.length),
      priority: "polite",
    },
  };
}

/**
 * The outcome of a load that failed, or null when it was aborted, which says
 * nothing and changes nothing. A feed with nothing in it is `empty`, in the
 * layer's own words; anything else is an error. A network failure while
 * `offline` (the device's own signal at the moment of failure) is worded as
 * that and said politely, since the connection notice has already said so.
 */
export function outcomeOfFailure(
  definition: LoadableLayer,
  error: unknown,
  now: number,
  offline = false,
): LoadOutcome | null {
  const kind = errorKind(error);
  if (kind === "aborted") {
    return null;
  }
  if (kind === "empty") {
    return {
      result: { status: { kind: "empty", updatedAt: now }, features: [] },
      spoken: {
        state: "empty",
        message: announceLayerEmpty(
          textOrMessage(definition.name),
          textOrMessage(definition.emptyText),
        ),
        priority: "polite",
      },
    };
  }
  if (kind === "network" && offline) {
    return {
      result: {
        status: { kind: "error", error: kind, offline: true },
        features: [],
      },
      spoken: {
        state: "error",
        message: announceLayerOffline(textOrMessage(definition.name)),
        priority: "polite",
      },
    };
  }
  return {
    result: { status: { kind: "error", error: kind }, features: [] },
    spoken: {
      state: "error",
      message: announceLayerError(textOrMessage(definition.name), kind),
      priority: "assertive",
    },
  };
}

/**
 * Loads what a layer wants through the source and works out what the layer
 * then shows and says. A `fresh` load asks the source to skip what it keeps
 * (see `LayerLoadRequest.fresh`). Resolves to null when the load was canceled, by its
 * own signal or because the source said it was aborted. `isOffline` is asked
 * when a load fails, not before it, so a failure is worded by what was true then.
 */
export async function loadOutcome(
  source: LayerSource,
  load: WantedLoad & { readonly fresh?: true },
  now: () => number,
  signal: AbortSignal,
  isOffline: () => boolean = () => false,
): Promise<LoadOutcome | null> {
  const { definition, controls, area, fresh } = load;
  try {
    const loaded = await source.load({
      definition,
      controls,
      now: now(),
      signal,
      ...(area ? { area } : {}),
      ...(fresh ? { fresh } : {}),
    });
    return outcomeOfFeatures(definition, loaded, now());
  } catch (error) {
    return signal.aborted
      ? null
      : outcomeOfFailure(definition, error, now(), isOffline());
  }
}
