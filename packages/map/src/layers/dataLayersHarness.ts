// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import {
  createFakeServices,
  FakeLayerCatalogue,
  type FakeServices,
  type LayerDefinition,
  SAMPLE_LAYERS,
} from "@mapcairn/core";
import type { Announce, AnnounceOptions } from "../ui/LiveRegion";
import { englishAnnounce } from "../ui/LiveRegion/englishAnnounce";
import { initialState, type SessionState } from "./dataLayersState";
import {
  type DataLayers,
  type UseDataLayersOptions,
  useDataLayersOf,
  useDataLayersSession,
} from "./useDataLayers";

/** The clock the data layers tests read. */
export const NOW = Date.UTC(2026, 10, 9, 12);

/**
 * A session made, connected and read as `DataLayers` in one call, for a test
 * that wants only the layers' state and actions. The app makes the session
 * with `useDataLayersSession` and hands it on, so it needs no such call.
 */
export function useDataLayers(options: UseDataLayersOptions = {}): DataLayers {
  return useDataLayersOf(useDataLayersSession(options));
}

/**
 * Lets every promise that is already settled, or settles on its own, run its
 * callbacks, so a test can say that something did not happen. It starts no
 * timer a test would otherwise wait on.
 */
export function settled(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

/** The state the data layers hold, changed the way a session changes it, with what has been announced. */
export interface DataLayersHarness {
  /** The fake services the catalogue and source come from. */
  readonly services: FakeServices;
  /** The layers in the catalogue, in order. */
  readonly definitions: readonly LayerDefinition[];
  /** The state as it is now. */
  readonly getState: () => SessionState;
  /** Changes the state as `useDataLayers` and the session do. */
  readonly update: (change: (state: SessionState) => SessionState) => void;
  /** Turns layers on through the state, as a person turning them on does. */
  readonly enable: (...ids: string[]) => void;
  /** Says a message the way the app-wide announcer is told: `announce` is the one to give a module that speaks. */
  readonly announce: Announce;
  /** What has been announced, in order, with the options each was sent with. */
  readonly said: () => { text: string; options: AnnounceOptions | undefined }[];
}

/** Starts a harness over a ready catalogue of `definitions`, with every layer off. */
export function createDataLayersHarness(
  definitions: readonly LayerDefinition[] = SAMPLE_LAYERS,
): DataLayersHarness {
  const services = createFakeServices({
    layers: new FakeLayerCatalogue(definitions),
  });
  let state = initialState(undefined, services.layers.getState(), false, NOW);
  const spoken: { text: string; options: AnnounceOptions | undefined }[] = [];
  return {
    services,
    definitions,
    getState: () => state,
    update(change) {
      state = change(state);
    },
    enable(...ids) {
      state = { ...state, enabled: [...state.enabled, ...ids] };
    },
    announce: englishAnnounce((text, options) => {
      spoken.push({ text, options });
    }),
    said: () => [...spoken],
  };
}
