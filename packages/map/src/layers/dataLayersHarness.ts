// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import {
  createFakeServices,
  FakeLayerCatalogue,
  type FakeServices,
  type FormatterRegistry,
  type LayerDefinition,
  type LayersUrlState,
  SAMPLE_LAYERS,
} from "@mapcairn/core";
import { useState } from "react";
import { useLatestRef } from "../hooks/useLatestRef";
import { useMessages, usePreferences, useServices } from "../services";
import type { Announce, AnnounceOptions } from "../ui/LiveRegion";
import { useAnnounce } from "../ui/LiveRegion";
import { englishAnnounce } from "../ui/LiveRegion/englishAnnounce";
import {
  createDataLayersSession,
  type DataLayersSession,
} from "./dataLayersSession";
import { initialState, type SessionState } from "./dataLayersState";
import {
  createSelectionSession,
  DEFAULT_FORMATTERS,
  NO_SELECTION_STORE,
} from "./selectionSession";
import { type DataLayers, useDataLayersOf } from "./useDataLayers";
import {
  type FeatureSelectionState,
  useFeatureSelectionOf,
} from "./useFeatureSelection";

/** The clock the data layers tests read. */
export const NOW = Date.UTC(2026, 10, 9, 12);

/** Options for {@link useDataLayersSession}. */
export interface UseDataLayersOptions {
  /** Layers and control values from a permalink. */
  readonly initial?: LayersUrlState;
  /** The clock. Defaults to `Date.now`. Give one that stays the same for the component's life. */
  readonly now?: () => number;
}

/**
 * A data layers session made once, over the tree's services, announcer and
 * online state, for a test of a part that wants a session of its own. The
 * map's mount makes the session itself (`createMountSessions`) and hands it on.
 */
export function useDataLayersSession(
  options: UseDataLayersOptions = {},
): DataLayersSession {
  const { layers: catalogue, layerSource } = useServices();
  const latest = useLatestRef({
    announce: useAnnounce(),
    online: usePreferences().online !== false,
    now: options.now ?? Date.now,
  });
  const [session] = useState(() =>
    createDataLayersSession({
      catalogue,
      layerSource,
      initial: options.initial,
      now: () => latest.current.now(),
      announce: () => latest.current.announce,
      isOffline: () => !latest.current.online,
    }),
  );
  return session;
}

/**
 * A session made and read as `DataLayers` in one call, which connects it while
 * the component is mounted, for a test that wants only the layers' state and
 * actions.
 */
export function useDataLayers(options: UseDataLayersOptions = {}): DataLayers {
  return useDataLayersOf(useDataLayersSession(options));
}

/** Options for {@link useFeatureSelection}. */
export interface UseFeatureSelectionOptions {
  /** The formatters card templates may name, for the titles in messages. Defaults to the built-ins. */
  readonly formatters?: FormatterRegistry;
}

/**
 * A selection session made once over the tree's store (one that holds nothing
 * when it has none), announcer and catalogue, and read as the selected set,
 * for a test of a part that wants a session of its own. The map's mount makes
 * the session itself.
 */
export function useFeatureSelection(
  layers: DataLayers,
  options: UseFeatureSelectionOptions = {},
): FeatureSelectionState | null {
  const { formatters = DEFAULT_FORMATTERS } = options;
  const store = useServices().selection;
  const latest = useLatestRef({
    announce: useAnnounce(),
    messages: useMessages(),
    formatters,
    now: layers.now,
  });
  const [session] = useState(() =>
    createSelectionSession({
      store: store ?? NO_SELECTION_STORE,
      announce: () => latest.current.announce,
      messages: () => latest.current.messages,
      formatters: () => latest.current.formatters,
      now: () => latest.current.now(),
    }),
  );
  return useFeatureSelectionOf(session, layers);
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
