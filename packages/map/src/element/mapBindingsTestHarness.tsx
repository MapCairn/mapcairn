// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
/**
 * Test support: the map's bindings, kept for one engine by `useMapBindings`
 * under the props a test of the layers or of the draw tool wants to vary, so
 * the test runs the real hook, bindings and session. The app never imports
 * this.
 */
import type {
  FormatterRegistry,
  MapAdapter,
  MapFeatureTap,
  MessageCatalogue,
} from "@mapcairn/core";
import type { DataLayersSession } from "../layers/dataLayersSession";
import { DEFAULT_FORMATTERS } from "../layers/selectionSession";
import type { UseDraw } from "../tools/DrawToolbar/useDraw";
import { useMapBindings } from "./useMapBindings";

const NO_HANDLES: UseDraw["handles"] = [];
const noop = () => undefined;

/** Props for {@link LayersBindingProbe}. */
export interface LayersBindingProbeProps {
  readonly adapter: MapAdapter | null;
  readonly messages: MessageCatalogue;
  readonly session: DataLayersSession;
  readonly onFeatureTap?: (tap: MapFeatureTap) => void;
  readonly ignoreTaps?: boolean;
  readonly formatters?: FormatterRegistry;
}

/** The layers session connected to the engine, and nothing else. */
export function LayersBindingProbe({
  adapter,
  messages,
  session,
  onFeatureTap,
  ignoreTaps = false,
  formatters = DEFAULT_FORMATTERS,
}: LayersBindingProbeProps) {
  useMapBindings(adapter, {
    layers: {
      session,
      options: { messages, formatters, ignoreTaps, onFeatureTap },
    },
    draw: {
      handles: NO_HANDLES,
      onHandleDrag: noop,
      onHandleHover: noop,
    },
  });
  return null;
}

/** The draw tool connected to the engine, and nothing else. */
export function DrawBindingProbe({
  adapter,
  draw,
}: {
  readonly adapter: MapAdapter | null;
  readonly draw: UseDraw;
}) {
  useMapBindings(adapter, { layers: null, draw });
  return null;
}
