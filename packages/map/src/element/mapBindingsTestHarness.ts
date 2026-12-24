// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
/**
 * Test support: the map's bindings (`createMapBindings`), kept for one engine
 * under the inputs a test of the layers or of the draw tool wants to vary, so
 * the test runs the real bindings and session. The app never imports this.
 */
import type {
  FakeServices,
  FormatterRegistry,
  MapAdapter,
  MapFeatureClick,
  MessageCatalog,
  UnitSystem,
} from "@mapcairn/core";
import type { DataLayers } from "../layers/dataLayers";
import { createDataLayersReader } from "../layers/dataLayersReader";
import { createDataLayersSession } from "../layers/dataLayersSession";
import { DEFAULT_FORMATTERS } from "../layers/selectionSession";
import { createDrawReader } from "../tools/DrawToolbar/drawReader";
import { createDrawSession } from "../tools/DrawToolbar/drawSession";
import type { DrawView } from "../tools/DrawToolbar/drawView";
import { createMapBindings, type MapBindingsInputs } from "./mapBindings";

const NO_HANDLES: DrawView["handles"] = [];
const noop = () => undefined;

/** What {@link mountLayersBinding} is given. */
export interface MountLayersBindingOptions {
  /** The services the catalog and the source come from. */
  readonly services: FakeServices;
  /** The engine to draw on, or null for a map that has none yet. */
  readonly adapter: MapAdapter | null;
  /** The catalog the labels are worded in. Defaults to the services'. */
  readonly messages?: MessageCatalog;
  /** The clock. Defaults to `Date.now`. */
  readonly now?: () => number;
  /** Told of each tap on a drawn feature. */
  readonly onFeatureClick?: (tap: MapFeatureClick) => void;
  /** The app says taps mean something else. */
  readonly ignoreTaps?: boolean;
  /** The formatters card templates may name. Defaults to the built-ins. */
  readonly formatters?: FormatterRegistry;
}

/** A layers session connected to an engine by the real bindings, and what a test does to it. */
export interface MountedLayersBinding {
  /** The layers' state and every action on them, read as the interface reads it. */
  readonly layers: () => DataLayers;
  /** Changes whether the app says taps mean something else. */
  readonly setIgnoreTaps: (ignoring: boolean) => void;
  /** Hands the bindings and the reader another catalog, as a change of language does. */
  readonly setMessages: (messages: MessageCatalog) => void;
  /** Stops the bindings and the session, as the map leaving the page does. */
  readonly unmount: () => void;
}

/** The layers session connected to the engine through the real bindings, and nothing else. */
export function mountLayersBinding({
  services,
  adapter,
  messages = services.messages,
  now = Date.now,
  onFeatureClick,
  ignoreTaps = false,
  formatters = DEFAULT_FORMATTERS,
}: MountLayersBindingOptions): MountedLayersBinding {
  const session = createDataLayersSession({
    catalog: services.layers,
    layerSource: services.layerSource,
    now,
    announce: () => noop,
    isOffline: () => false,
  });
  const reader = createDataLayersReader(session);
  let current = { messages, ignoreTaps };
  const inputs = (): MapBindingsInputs => ({
    layers: {
      session,
      options: {
        messages: current.messages,
        formatters,
        ignoreTaps: current.ignoreTaps,
        onFeatureClick,
      },
    },
    draw: { handles: NO_HANDLES, onHandleDrag: noop, onHandleHover: noop },
  });
  const bindings = adapter ? createMapBindings(adapter, inputs()) : null;
  const disconnect = session.connect();
  const change = (next: Partial<typeof current>) => {
    current = { ...current, ...next };
    bindings?.update(inputs());
  };
  return {
    layers: () => reader.read(current.messages.language),
    setIgnoreTaps: (ignoring) => change({ ignoreTaps: ignoring }),
    setMessages: (next) => change({ messages: next }),
    unmount() {
      bindings?.stop();
      disconnect();
    },
  };
}

/** What {@link mountDrawBinding} is given. */
export interface MountDrawBindingOptions {
  /** The services the ports and the catalog come from. */
  readonly services: FakeServices;
  /** The engine to give the handles to. */
  readonly adapter: MapAdapter;
  /** Whether the tool is open. Defaults to true. */
  readonly active?: boolean;
  /** The units the measure is given in. Defaults to metric. */
  readonly units?: UnitSystem;
}

/** A draw session connected to an engine by the real bindings, and what a test does to it. */
export interface MountedDrawBinding {
  /** The tool's state and every action on it, read as the interface reads it. */
  readonly draw: () => DrawView;
  /** Stops the bindings and the session, as the map leaving the page does. */
  readonly unmount: () => void;
}

/** The draw tool connected to the engine through the real bindings, and nothing else. */
export function mountDrawBinding({
  services,
  adapter,
  active = true,
  units = "metric",
}: MountDrawBindingOptions): MountedDrawBinding {
  const session = createDrawSession({
    messages: () => services.messages,
    units: () => units,
    announce: () => noop,
    active: () => active,
    getAdapter: () => adapter,
    projection: () => "flat",
    fileSaver: () => services.fileSaver,
    clipboard: () => services.clipboard,
    url: () => services.url,
    fileOpener: () => services.fileOpener,
    linkedShapes: () => services.url.read().shapes,
    linkState: () => ({}),
  });
  const reader = createDrawReader(session);
  const draw = () =>
    reader.read({
      units,
      active,
      projection: "flat",
      messages: services.messages,
    });
  const bindings = createMapBindings(adapter, { layers: null, draw: draw() });
  // As a commit would: the bindings are given what the session now says.
  const unsubscribe = session.subscribe(() =>
    bindings.update({ layers: null, draw: draw() }),
  );
  const stop = session.start();
  return {
    draw,
    unmount() {
      unsubscribe();
      bindings.stop();
      stop();
    },
  };
}
