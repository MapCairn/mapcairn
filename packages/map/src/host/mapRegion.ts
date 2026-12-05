// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import {
  type LatLng,
  type MapAdapter,
  type MapKeyEvent,
  type MapKeyHelpEntry,
  type MapKeyOptions,
  type MessageCatalogue,
  mapKeyAction,
  type ViewState,
} from "@mapcairn/core";
import {
  setAttributeIfChanged,
  setClassNameIfChanged,
  setTextIfChanged,
} from "../lit/writeIfChanged";
import { visuallyHidden } from "../ui/VisuallyHidden/VisuallyHidden.css";
import { landmarkName } from "./landmarkName";
import { createLongPress, type MapLongPressEvent } from "./longPress";
import {
  createMapEngineSession,
  type MapEngineInputs,
  type MapEngineSession,
} from "./mapEngineSession";
import {
  createUserZoomListeners,
  keyboardInstructions,
  runKeyAction,
} from "./mapKeys";
import * as styles from "./mapRegion.css";
import { createPointerPosition } from "./pointerPosition";

/** The pointer shown over the map: grab for panning, crosshair while measuring. */
export type MapCursor = "grab" | "crosshair";

/** What stays the same for the life of one region. */
export interface MapRegionConfig {
  /** The view the engine mounts with. Later changes are ignored. */
  readonly initialView: ViewState;
  /** The id of the map region, for example the target of a skip link. */
  readonly id?: string;
  /** Sets `data-testid` on the map region. */
  readonly testId?: string;
  /** The id of the hidden keyboard instructions, which the region names as its description. */
  readonly helpId: string;
}

/** What the region is told on every render of whoever owns it. */
export interface MapRegionInputs {
  /** What the engine's session is told: the factory, the basemap, the preferences and the callbacks. */
  readonly engine: Omit<
    MapEngineInputs,
    "onMoveEnd" | "shouldDropClick" | "onUserZoom"
  >;
  /** The catalogue the region's name, role and instructions are looked up in. */
  readonly messages: MessageCatalogue;
  /** The name of this map, for a page with more than one. */
  readonly label?: string;
  /** The pointer shown over the map. */
  readonly cursor: MapCursor;
  /** Extra lines for the hidden keyboard instructions. */
  readonly keyHelp: readonly MapKeyHelpEntry[];
  /** Which of the optional map keys the instructions list. */
  readonly shortcuts: MapKeyOptions;
  /** Called by a long-press or a right-click. */
  readonly onLongPress?: (event: MapLongPressEvent) => void;
  /** Receives the position under a mouse or pen, or null when it leaves. */
  readonly onPointerMove?: (latlng: LatLng | null) => void;
  /** The P key. */
  readonly onDropPinKey?: () => void;
  /** The I key. */
  readonly onIdentifyKey?: () => void;
  /** The Escape key. */
  readonly onEscape?: () => void;
  /** Runs before the map's own keys. Return true to say the key was handled. */
  readonly onKeyCommand?: (event: MapKeyEvent) => boolean;
}

/** The map region, drawn by plain code into a container it is lent. */
export interface MapRegion {
  /** The engine's life, as a store. The same object until something changes. */
  readonly session: Pick<MapEngineSession, "getSnapshot" | "subscribe">;
  /** Calls `listener` each time the person zooms the map themselves. Returns the function that stops it. */
  readonly onUserZoom: (listener: () => void) => () => void;
  /**
   * Draws the region into `container`: the `section` that is the map and its
   * one focus stop, the engine slot, the loading track and the hidden
   * instructions. Nothing is drawn before this, so a region can be made where
   * there is no DOM. The engine starts with {@link MapRegion.start}.
   */
  mount(container: HTMLElement): void;
  /**
   * Starts the engine in the mounted region. An owner that wants what it
   * connects to the region to be in place before the engine can be reported
   * as drawing calls this after it has done so. Does nothing twice, or before
   * {@link MapRegion.mount}.
   */
  start(): void;
  /** Takes the engine down and the region out of the container. {@link MapRegion.mount} draws it again. */
  unmount(): void;
  /**
   * Calls `callback` each time the region is taken down, before the engine
   * goes, so what is connected to the engine can disconnect from a live one.
   * It is kept across mounts. Returns the function that forgets it.
   */
  onUnmount(callback: () => void): () => void;
  /**
   * Calls `callback` each time the region has been drawn into a container,
   * so what was disconnected when it was taken down can connect again. It is
   * kept across mounts. Returns the function that forgets it.
   */
  onMount(callback: () => void): () => void;
  /** Takes what is true now. Call it on every render of the owner. */
  update(inputs: MapRegionInputs): void;
  /**
   * Puts `node` in the region, in front of the loading track, and returns the
   * function that takes it out. Throws before the region is mounted or after it is
   * taken down, because nothing is there to hold it.
   */
  insert(node: Node): () => void;
  /** The mounted adapter, or null while there is none. */
  getAdapter(): MapAdapter | null;
}

/** The names the region's DOM answers to. */
const LOADING_TEST_ID = "map-loading";

/**
 * The map region with no framework: the `section` that is the single focus
 * stop of the map, the slot the engine draws in, the thin loading track and
 * the hidden keyboard instructions, with the engine's life
 * (`createMapEngineSession`), the keys, the long-press and the pointer
 * position wired to it. An owner lends it a container: the chrome element's
 * own box, where the chrome puts the map.
 *
 * @remarks
 * - Keyboard and long-press are implemented here once, against the adapter;
 *   the engine's own key handling is turned off.
 * - No style attributes are written, so it works under `style-src 'self'`.
 * - `update` takes the latest of everything the owner knows,
 *   and the engine's own changes reach it through the session.
 *
 * @param config What stays the same for the life of the region.
 * @param first What is true when it is made.
 */
export function createMapRegion(
  config: MapRegionConfig,
  first: MapRegionInputs,
): MapRegion {
  let inputs = first;
  let adapter: MapAdapter | null = null;
  let drawn: {
    readonly section: HTMLElement;
    readonly slot: HTMLElement;
    readonly help: HTMLElement;
    readonly stop: AbortController;
    readonly stopSession: () => void;
  } | null = null;
  let loadingTrack: HTMLElement | null = null;
  let started = false;
  const unmounting = new Set<() => void>();
  const mounting = new Set<() => void>();

  const userZoom = createUserZoomListeners();
  const longPress = createLongPress(() => ({
    host: drawn?.section ?? null,
    getAdapter: () => adapter,
    onLongPress: inputs.onLongPress,
  }));
  const pointer = createPointerPosition(() => ({
    host: drawn?.section ?? null,
    getAdapter: () => adapter,
    onPointerMove: inputs.onPointerMove,
  }));

  const engineInputs = (): MapEngineInputs => ({
    ...inputs.engine,
    onMoveEnd: longPress.cancel,
    shouldDropClick: longPress.consumeClick,
    onUserZoom: userZoom.notify,
  });
  const session = createMapEngineSession(
    {
      initialView: config.initialView,
      engineClassName: styles.engineElement,
      adapterChanged: (next) => {
        adapter = next;
      },
    },
    engineInputs(),
  );

  /** Styles the loading track for the motion preference, which can change while it is shown. */
  const applyMotion = (track: HTMLElement) => {
    const motion = inputs.engine.reducedMotion ? "static" : "animated";
    track.className = styles.loadingTrack[motion];
    track.dataset.motion = motion;
  };

  const makeLoadingTrack = (): HTMLElement => {
    const track = document.createElement("div");
    applyMotion(track);
    track.dataset.testid = LOADING_TEST_ID;
    track.setAttribute("aria-hidden", "true");
    const bar = document.createElement("div");
    bar.className = styles.loadingBar;
    track.append(bar);
    return track;
  };

  /** Brings the region's attributes and its loading track in line with the engine. */
  const syncEngineState = () => {
    if (!drawn) {
      return;
    }
    const { section } = drawn;
    const state = session.getSnapshot();
    setAttributeIfChanged(section, "aria-busy", String(state.loading));
    setAttributeIfChanged(section, "data-projection", state.projection);
    if (state.error) {
      setAttributeIfChanged(section, "data-state", "error");
    } else if (section.hasAttribute("data-state")) {
      section.removeAttribute("data-state");
    }
    if (state.loading && !loadingTrack) {
      loadingTrack = makeLoadingTrack();
      section.append(loadingTrack);
    } else if (!state.loading && loadingTrack) {
      loadingTrack.remove();
      loadingTrack = null;
    }
    if (loadingTrack) {
      applyMotion(loadingTrack);
    }
  };

  /** Brings the region's name, role, description and instructions in line with the inputs. */
  const syncInputs = () => {
    if (!drawn) {
      return;
    }
    const { messages, label, cursor, keyHelp, shortcuts } = inputs;
    setClassNameIfChanged(drawn.section, styles.host[cursor]);
    setAttributeIfChanged(
      drawn.section,
      "aria-label",
      landmarkName(messages, "host.map.label", label),
    );
    setAttributeIfChanged(
      drawn.section,
      "aria-roledescription",
      messages.t("host.map.roleDescription", {}),
    );
    setTextIfChanged(
      drawn.help,
      keyboardInstructions(messages, keyHelp, shortcuts),
    );
  };

  const onKeyDown = (event: KeyboardEvent) => {
    const section = drawn?.section;
    const target = event.target as Node;
    if (
      !adapter ||
      !drawn ||
      (target !== section && !drawn.slot.contains(target))
    ) {
      return;
    }
    if (inputs.onKeyCommand?.(event)) {
      event.preventDefault();
      return;
    }
    const action = mapKeyAction(event);
    if (!action) {
      return;
    }
    event.preventDefault();
    runKeyAction(adapter, action, {
      onDropPinKey: inputs.onDropPinKey,
      onIdentifyKey: inputs.onIdentifyKey,
      onEscape: inputs.onEscape,
      onUserZoom: userZoom.notify,
    });
  };

  const listen = (section: HTMLElement, signal: AbortSignal) => {
    const on = <Type extends keyof HTMLElementEventMap>(
      type: Type,
      handler: (event: HTMLElementEventMap[Type]) => void,
    ) => section.addEventListener(type, handler, { signal });
    on("keydown", onKeyDown);
    on("pointerdown", longPress.onPointerDown);
    on("pointermove", (event) => {
      longPress.onPointerMove(event);
      pointer.onPointerMove(event);
    });
    on("pointerup", longPress.onPointerUp);
    on("pointercancel", longPress.onPointerCancel);
    on("contextmenu", longPress.onContextMenu);
    on("pointerleave", (event) =>
      pointer.onPointerLeave({
        pointerType: event.pointerType,
        relatedTarget: event.relatedTarget,
      }),
    );
  };

  return {
    session,
    onUserZoom: userZoom.subscribe,
    getAdapter: () => adapter,
    mount(container) {
      if (drawn) {
        return;
      }
      const section = document.createElement("section");
      if (config.id !== undefined) {
        section.id = config.id;
      }
      if (config.testId !== undefined) {
        section.dataset.testid = config.testId;
      }
      section.tabIndex = 0;
      section.dataset.mapHost = "";
      section.setAttribute("aria-describedby", config.helpId);
      const slot = document.createElement("div");
      slot.className = styles.engineSlot;
      section.append(slot);
      const help = document.createElement("span");
      help.id = config.helpId;
      help.className = visuallyHidden;
      const stop = new AbortController();
      listen(section, stop.signal);
      const stopSession = session.subscribe(syncEngineState);
      drawn = { section, slot, help, stop, stopSession };
      syncInputs();
      syncEngineState();
      container.append(section, help);
      for (const callback of [...mounting]) {
        callback();
      }
    },
    start() {
      if (!drawn || started) {
        return;
      }
      started = true;
      session.attach(drawn.section, drawn.slot);
    },
    unmount() {
      if (!drawn) {
        return;
      }
      for (const callback of [...unmounting]) {
        callback();
      }
      session.detach();
      started = false;
      pointer.dispose();
      drawn.stop.abort();
      drawn.stopSession();
      drawn.section.remove();
      drawn.help.remove();
      drawn = null;
      loadingTrack = null;
    },
    onUnmount(callback) {
      unmounting.add(callback);
      return () => {
        unmounting.delete(callback);
      };
    },
    onMount(callback) {
      mounting.add(callback);
      return () => {
        mounting.delete(callback);
      };
    },
    update(next) {
      const factory = inputs.engine.createAdapter;
      inputs = next;
      session.update(engineInputs());
      // A new factory mounts the engine again.
      if (drawn && started && next.engine.createAdapter !== factory) {
        session.detach();
        session.attach(drawn.section, drawn.slot);
      }
      syncInputs();
      syncEngineState();
    },
    insert(node) {
      if (!drawn) {
        throw new Error("A map region takes nothing before it is mounted.");
      }
      drawn.section.insertBefore(node, loadingTrack);
      const { section } = drawn;
      return () => {
        if (node.parentNode === section) {
          section.removeChild(node);
        }
      };
    },
  };
}
