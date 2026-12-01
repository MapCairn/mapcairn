// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import {
  type BasemapDefinition,
  type LatLng,
  type MapAdapter,
  type MapClickEvent,
  type MapEngineError,
  type MapKeyAction,
  type MapKeyHelpEntry,
  type MapKeyOptions,
  type MessageCatalogue,
  mapKeyAction,
  mapKeyHelp,
  resolveText,
  type ViewState,
} from "@mapcairn/core";
import {
  type KeyboardEvent,
  type ReactNode,
  useCallback,
  useId,
  useMemo,
  useRef,
} from "react";
import { useLoadedPrivateElements } from "../lit/usePrivateElements";
import { useMessages, usePreferences } from "../services";
import { LiveRegionScope } from "../ui/LiveRegion";
import { StatusMessageFocusProvider } from "../ui/StatusMessage";
import { VisuallyHidden } from "../ui/VisuallyHidden";
import { MapCannotStart } from "./MapCannotStart";
import * as mapCannotStartStyles from "./MapCannotStart.css";
import { MapContext, type MapContextValue } from "./MapContext";
import * as styles from "./MapView.css";
import { useAnnouncementFormat } from "./useAnnouncementFormat";
import { useDrawnByAServer } from "./useDrawnByAServer";
import { landmarkName } from "./useLandmarkName";
import { type MapLongPressEvent, useLongPress } from "./useLongPress";
import { useMapEngine } from "./useMapEngine";
import { usePointerPosition } from "./usePointerPosition";
import { ELEMENTS_LOAD_TIMEOUT_MS, useWaitedTooLong } from "./useWaitedTooLong";

/** The pointer shown over the map: grab for panning, crosshair while measuring. */
export type MapCursor = "grab" | "crosshair";

/** Props for {@link MapView}. */
export interface MapViewProps {
  /** The view the engine mounts with. Later changes are ignored. */
  readonly initialView: ViewState;
  /** The active basemap. A change is applied to the mounted engine with `setBasemap`. */
  readonly basemap: BasemapDefinition;
  /** Called when the view stops changing (`moveEnd`), not on every frame. */
  readonly onViewChange?: (view: ViewState) => void;
  /**
   * Called when the engine cannot start or stops working. The
   * app decides what to show, for example a message when WebGL is missing.
   */
  readonly onEngineError?: (
    error: MapEngineError,
    basemap: BasemapDefinition,
  ) => void;
  /**
   * Called when a change of `basemap` has loaded on the mounted engine, so
   * the app can save the choice only once it is known to work.
   */
  readonly onBasemapApplied?: (basemap: BasemapDefinition) => void;
  /**
   * Called when a change of `basemap` could not load. The map keeps drawing
   * `kept`, the basemap that last loaded, and this is not an engine error:
   * `useMap().error` stays null. Passing `kept` back as `basemap` causes no
   * second swap.
   */
  readonly onBasemapError?: (
    error: MapEngineError,
    failed: BasemapDefinition,
    kept: BasemapDefinition,
  ) => void;
  /**
   * Called when every tile of the basemap being drawn failed to load and none
   * loaded, once the map settled (its provider is down). The map keeps
   * working, so the host decides whether to draw another basemap instead.
   */
  readonly onBasemapUnavailable?: (basemap: BasemapDefinition) => void;
  /** A click or tap on the map. Not called for the click that ends a long-press. */
  readonly onClick?: (event: MapClickEvent) => void;
  /** A long-press (touch or mouse) or a right-click. */
  readonly onLongPress?: (event: MapLongPressEvent) => void;
  /**
   * The position under a mouse or pen, at most once per frame, or null when
   * it leaves the map. For the cursor coordinates readout; touch is ignored.
   * Leaving the map for `MapReadout` reports nothing, so the coordinates stay
   * put while the readout grows under the pointer: pass `MapReadout` an
   * `onCursorLeave` that clears the position, or it stays shown after the
   * pointer leaves the readout.
   */
  readonly onPointerMove?: (latlng: LatLng | null) => void;
  /** The P key, which drops a pin at the centre of the map. */
  readonly onDropPinKey?: () => void;
  /** The I key, which lists the features at the centre of the map. */
  readonly onIdentifyKey?: () => void;
  /** The Escape key while the map has focus. */
  readonly onEscape?: () => void;
  /**
   * Runs before the map's own keys, with each key pressed on the map region.
   * Return true to say the key was handled: the map then does nothing with it
   * and its default is prevented. A tool uses this to take keys the map would
   * otherwise use, such as the arrows that move a selected point.
   */
  readonly onKeyCommand?: (event: KeyboardEvent<HTMLElement>) => boolean;
  /**
   * Extra lines for the hidden keyboard instructions, after the map's own,
   * for the keys a tool adds while it is open. Descriptions are used as
   * written, so write each as a complete sentence without a trailing full
   * stop.
   */
  readonly keyHelp?: readonly MapKeyHelpEntry[];
  /**
   * Which of the optional map keys the hidden instructions list: `pin` for P
   * and `identify` for I, each true by default. Set one false when the host
   * passes no handler for that key, so the instructions list only keys that
   * work.
   */
  readonly shortcuts?: MapKeyOptions;
  /** Defaults to `grab`. */
  readonly cursor?: MapCursor;
  /** Overlays and other content that reads the map through `useMap`. */
  readonly children?: ReactNode;
  /** The id of the map region, for example the target of a skip link. */
  readonly id?: string;
  /**
   * Renders the chrome around the map, inside the map context. It receives
   * the map region (with its hidden keyboard help) and returns the tree to
   * render in its place, so controls that call `useMap`, such as the scale
   * bar and the credits, can sit beside the map rather than inside it:
   * `chrome={(map) => <MapChrome background={map} ... />}`. Called on every
   * render; put hooks in the components it returns, not in the function.
   */
  readonly chrome?: (map: ReactNode) => ReactNode;
  /** Sets `data-testid` on the map region. */
  readonly testId?: string;
  /**
   * The name of this map, in the language of the page, for a page with more
   * than one: "Pine" makes the map region "Map (Pine)", the search "Search
   * (Pine)", the map tools "Map tools (Pine)", and so on for the map scale,
   * the measuring and drawing toolbars and the credits, so no two landmarks
   * on the page share a name. Leave it out for a page with one map, where the
   * names stay as they are. A sheet's name is its `title`, which the host
   * writes.
   */
  readonly label?: string;
}

/**
 * What the element's mount gives the view beyond its public props. Not
 * exported from the package.
 */
export interface MapViewInternalProps extends MapViewProps {
  /**
   * Whether what the map's own parts announce starts with the `label`. True
   * unless set. False when a `LiveRegionScope` above the view already puts the
   * label on announcements, for hooks the view cannot reach from inside, so
   * the label is not said twice.
   */
  readonly announceLabel?: boolean;
  /**
   * Whether the notice that stands in the place of a map whose interface could
   * not load is wrapped in the page's `main` landmark, as the chrome of a drawn
   * map is. False unless set.
   */
  readonly mainLandmark?: boolean;
}

/**
 * The hidden keyboard instructions, as plain sentences in the catalogue's
 * language: each line is "keys: description." by default. The description is
 * used exactly as the catalogue wrote it, so no code changes its case.
 */
function keyboardInstructions(
  messages: MessageCatalogue,
  extra: readonly MapKeyHelpEntry[],
  shortcuts: MapKeyOptions,
): string {
  return [...mapKeyHelp(shortcuts), ...extra]
    .map(({ keys, description }) =>
      messages.t("host.map.keyInstruction", {
        keys: resolveText(messages, keys),
        description: resolveText(messages, description),
      }),
    )
    .join(" ");
}

/** Runs a key action against the adapter. */
function runKeyAction(
  adapter: MapAdapter,
  action: MapKeyAction,
  props: Pick<MapViewProps, "onDropPinKey" | "onIdentifyKey" | "onEscape"> & {
    readonly onUserZoom: () => void;
  },
): void {
  switch (action.type) {
    case "pan":
      adapter.panBy(action.dx, action.dy);
      break;
    case "zoomIn":
      adapter.zoomIn();
      props.onUserZoom();
      break;
    case "zoomOut":
      adapter.zoomOut();
      props.onUserZoom();
      break;
    case "rotate":
      adapter.rotateBy(action.degrees);
      break;
    case "resetBearing":
      adapter.resetBearing();
      break;
    case "dropPin":
      props.onDropPinKey?.();
      break;
    case "identify":
      props.onIdentifyKey?.();
      break;
    case "escape":
      props.onEscape?.();
      break;
  }
}

/** The map view once its interface can be drawn: the engine, the region and the chrome. */
function DrawnMapView({
  initialView,
  basemap,
  onViewChange,
  onEngineError,
  onBasemapApplied,
  onBasemapError,
  onBasemapUnavailable,
  onClick,
  onLongPress,
  onPointerMove,
  onDropPinKey,
  onIdentifyKey,
  onEscape,
  onKeyCommand,
  keyHelp,
  shortcuts = {},
  cursor = "grab",
  children,
  id,
  chrome,
  testId,
  label,
  announceLabel = true,
}: MapViewInternalProps) {
  const hostRef = useRef<HTMLElement>(null);
  const slotRef = useRef<HTMLDivElement>(null);
  const adapterRef = useRef<MapAdapter | null>(null);
  const helpId = useId();
  const { reducedMotion } = usePreferences();
  const messages = useMessages();
  const { t } = messages;
  const mapName = landmarkName(messages, "host.map.label", label);
  const labelFormat = useAnnouncementFormat(label);
  const formatAnnouncement = announceLabel ? labelFormat : undefined;

  const getAdapter = useCallback(() => adapterRef.current, []);
  const longPress = useLongPress({ hostRef, getAdapter, onLongPress });
  const pointer = usePointerPosition({ hostRef, getAdapter, onPointerMove });

  // Listeners for zooms the person makes on the map itself. A set in a ref,
  // not state: a gesture reports many steps, and none should re-render.
  const userZoomListeners = useRef(new Set<() => void>());
  const notifyUserZoom = useCallback(() => {
    for (const listener of [...userZoomListeners.current]) {
      listener();
    }
  }, []);
  const onUserZoom = useCallback((listener: () => void) => {
    userZoomListeners.current.add(listener);
    return () => {
      userZoomListeners.current.delete(listener);
    };
  }, []);

  const engine = useMapEngine({
    hostRef,
    slotRef,
    adapterRef,
    engineClassName: styles.engineElement,
    initialView,
    basemap,
    onViewChange,
    onEngineError,
    onBasemapApplied,
    onBasemapError,
    onBasemapUnavailable,
    onClick,
    onMoveEnd: longPress.cancel,
    shouldDropClick: longPress.consumeClick,
    onUserZoom: notifyUserZoom,
  });
  const map = useMemo<MapContextValue>(
    () => ({ ...engine, onUserZoom, label }),
    [engine, onUserZoom, label],
  );

  const onKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    const adapter = adapterRef.current;
    const target = event.target as Node;
    if (
      !adapter ||
      (target !== event.currentTarget && !slotRef.current?.contains(target))
    ) {
      return;
    }
    if (onKeyCommand?.(event)) {
      event.preventDefault();
      return;
    }
    const action = mapKeyAction(event);
    if (!action) {
      return;
    }
    event.preventDefault();
    runKeyAction(adapter, action, {
      onDropPinKey,
      onIdentifyKey,
      onEscape,
      onUserZoom: notifyUserZoom,
    });
  };

  const motion = reducedMotion ? "static" : "animated";

  const instructions = keyboardInstructions(messages, keyHelp ?? [], shortcuts);

  const region = (
    <>
      {/* biome-ignore lint/a11y/noNoninteractiveElementInteractions: the focused map region is the one keyboard and pointer target for panning, zooming, pins and long-press; each gesture has a button or key equivalent. */}
      <section
        ref={hostRef}
        id={id}
        aria-label={mapName}
        aria-roledescription={t("host.map.roleDescription", {})}
        aria-describedby={helpId}
        aria-busy={map.loading}
        // biome-ignore lint/a11y/noNoninteractiveTabindex: the map region is the keyboard target for panning, zooming and pins.
        tabIndex={0}
        data-map-host=""
        data-projection={map.projection}
        data-state={map.error ? "error" : undefined}
        data-testid={testId}
        className={styles.host[cursor]}
        onKeyDown={onKeyDown}
        {...longPress.handlers}
        onPointerMove={(event) => {
          longPress.handlers.onPointerMove(event);
          pointer.onPointerMove(event);
        }}
        onPointerLeave={pointer.onPointerLeave}
      >
        <div ref={slotRef} className={styles.engineSlot} />
        {children}
        {map.loading ? (
          <div
            className={styles.loadingTrack[motion]}
            data-testid="map-loading"
            data-motion={motion}
            aria-hidden="true"
          >
            <div className={styles.loadingBar} />
          </div>
        ) : null}
      </section>
      <VisuallyHidden id={helpId}>{instructions}</VisuallyHidden>
    </>
  );

  const content = chrome ? chrome(region) : region;

  return (
    <MapContext.Provider value={map}>
      <LiveRegionScope format={formatAnnouncement}>
        <StatusMessageFocusProvider fallback={map.focusMap}>
          {content}
        </StatusMessageFocusProvider>
      </LiveRegionScope>
    </MapContext.Provider>
  );
}

/**
 * The engine host: the map region and the single focus stop of the map. It
 * mounts the adapter the services build, without knowing which engine that
 * is, and provides the live map to `children` through `useMap`.
 *
 * @remarks
 * - Keyboard and long-press are implemented here once, against the adapter;
 *   the engine's own key handling is turned off.
 * - A new basemap is swapped in on the mounted engine, keeping the centre,
 *   zoom and bearing. This component, its children and the chrome around it
 *   stay mounted.
 * - Part of the interface is fetched apart, once for the page. A map view
 *   mounted in the browser renders nothing until that part has arrived, and
 *   neither `chrome` nor `children` are mounted before then, so every control
 *   is in the page when they are. This is not in `0.2.0` or any earlier
 *   release, where the empty map region is rendered at once.
 * - A server renders the empty region and `chrome`, and the view that hydrates
 *   that markup keeps it and starts the engine without waiting. In releases
 *   after `0.2.0` a segmented control in it is absent from the server's markup
 *   and is drawn once that part has arrived. So are the map readout and the
 *   map credits: a view a server drew has them only once the private elements
 *   in that part load.
 * - If that part cannot be loaded, the view shows a notice that the map could
 *   not start, in a region named as the map is, in place of anything it had
 *   drawn. A view mounted in the browser does the same when the part has not
 *   arrived after 30 seconds, because it has nothing else to show. A view a
 *   server drew has a working map by then, so it keeps it however long the
 *   load takes, and draws the missing controls if they arrive. With the notice
 *   the view announces it and calls `onEngineError` once, with an
 *   `interface-load-failed` error, from a layout effect as the notice mounts,
 *   so a placeholder removed there is never painted beside it. Reloading the
 *   page tries again. None of this is in `0.2.0` or any earlier release.
 * - No style attributes are rendered, so it works under `style-src 'self'`.
 *   `data-zoom` is written with `setAttribute` once the engine reports a zoom.
 * - The host fills its parent; `MapChrome` owns its placement.
 * - The whole output, including `chrome`, is inside the map context.
 */
export function MapView({ ...props }: MapViewProps) {
  return <MapViewInternal {...props} />;
}

/**
 * {@link MapView} with the options only the element's mount uses. Imported by
 * file path, not through the package.
 */
export function MapViewInternal(props: MapViewInternalProps) {
  const elements = useLoadedPrivateElements();
  const serverDrawn = useDrawnByAServer();
  // Only a view that is holding itself back has a limit to its wait.
  const gaveUp = useWaitedTooLong(
    !serverDrawn && elements.status === "loading",
    ELEMENTS_LOAD_TIMEOUT_MS,
  );
  const failed = gaveUp || elements.status === "failed";
  if (!failed && (serverDrawn || elements.status === "ready")) {
    return <DrawnMapView {...props} />;
  }
  if (!failed) {
    return null;
  }
  const notice = (
    <MapCannotStart
      basemap={props.basemap}
      onEngineError={props.onEngineError}
      id={props.id}
      testId={props.testId}
      label={props.label}
      announceLabel={props.announceLabel}
    />
  );
  return props.mainLandmark ? (
    <main className={mapCannotStartStyles.main}>{notice}</main>
  ) : (
    notice
  );
}
