// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import type {
  BasemapDefinition,
  LatLng,
  MapClickEvent,
  MapEngineError,
  MapKeyEvent,
  MapKeyHelpEntry,
  MapKeyOptions,
  ViewState,
} from "@mapcairn/core";
import {
  type ReactNode,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { useScopedId } from "../ids/useScopedId";
import { useLoadedPrivateElements } from "../lit/usePrivateElements";
import {
  useMapAdapterFactory,
  useMessages,
  usePreferences,
  useSettings,
} from "../services";
import { LiveRegionScope } from "../ui/LiveRegion";
import type { MapLongPressEvent } from "./longPress";
import { MapCannotStart } from "./MapCannotStart";
import * as mapCannotStartStyles from "./MapCannotStart.css";
import { MapContext, type MapContextValue } from "./MapContext";
import * as styles from "./MapView.css";
import {
  createMapRegion,
  type MapCursor,
  type MapRegion,
  type MapRegionInputs,
} from "./mapRegion";
import { useAnnouncementFormat } from "./useAnnouncementFormat";
import { useWaitedTooLong } from "./useWaitedTooLong";
import { ELEMENTS_LOAD_TIMEOUT_MS } from "./waitLimit";

export type { MapCursor };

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
  readonly onKeyCommand?: (event: MapKeyEvent) => boolean;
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
  /** The id of the map region, for example the target of a skip link. */
  readonly id?: string;
  /**
   * Renders the chrome around the map, inside the map context. It receives
   * the box the map region is drawn into (the region, with its hidden
   * keyboard help, is plain DOM lent to it) and the region itself, and returns
   * the tree to render in its place, so controls that call `useMap`, such as
   * the scale bar and the credits, can sit beside the map rather than inside
   * it: `chrome={(box, region) => <Chrome region={region} ... />}`. Called on
   * every render; put hooks in the components it returns, not in the function.
   */
  readonly chrome?: (box: ReactNode, region: MapRegion) => ReactNode;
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
 * Where the map region is drawn: an empty box that adds none of its own,
 * which the plain region (`createMapRegion`) is lent for as long as it is in
 * the page. The chrome puts it where the map goes.
 */
function MapRegionContainer({ region }: { readonly region: MapRegion }) {
  const container = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const lent = container.current;
    if (!lent) {
      return;
    }
    region.mount(lent);
    return region.unmount;
  }, [region]);
  // After the effects of what is connected to the engine, which the owner's
  // `ready` promise relies on: the engine is reported as drawing only once the
  // interface around it is in place.
  useEffect(() => {
    region.start();
  }, [region]);
  return <div ref={container} className={styles.regionContainer} />;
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
  keyHelp = [],
  shortcuts = {},
  cursor = "grab",
  id,
  chrome,
  testId,
  label,
  announceLabel = true,
}: MapViewInternalProps) {
  const helpId = useScopedId("map-help");
  const createAdapter = useMapAdapterFactory();
  const { reducedMotion } = usePreferences();
  const { projection } = useSettings().settings;
  const messages = useMessages();
  const labelFormat = useAnnouncementFormat(label);
  const formatAnnouncement = announceLabel ? labelFormat : undefined;

  const inputs: MapRegionInputs = {
    engine: {
      createAdapter,
      reducedMotion,
      projection,
      basemap,
      onViewChange,
      onEngineError,
      onBasemapApplied,
      onBasemapError,
      onBasemapUnavailable,
      onClick,
    },
    messages,
    label,
    cursor,
    keyHelp,
    shortcuts,
    onLongPress,
    onPointerMove,
    onDropPinKey,
    onIdentifyKey,
    onEscape,
    onKeyCommand,
  };
  const [region] = useState(() =>
    createMapRegion({ initialView, id, testId, helpId }, inputs),
  );
  // Every commit, so a callback is the latest one when the engine calls it.
  useLayoutEffect(() => {
    region.update(inputs);
  });
  const engine = useSyncExternalStore(
    region.session.subscribe,
    region.session.getSnapshot,
    region.session.getSnapshot,
  );
  const { onUserZoom } = region;
  const map = useMemo<MapContextValue>(
    () => ({ ...engine, onUserZoom, label }),
    [engine, onUserZoom, label],
  );

  const container = <MapRegionContainer region={region} />;
  const content = chrome ? chrome(container, region) : container;

  return (
    <MapContext.Provider value={map}>
      <LiveRegionScope format={formatAnnouncement} messages={messages}>
        {content}
      </LiveRegionScope>
    </MapContext.Provider>
  );
}

/**
 * The engine host: the map region and the single focus stop of the map. It
 * mounts the adapter the services build, without knowing which engine that
 * is, and provides the live map to `chrome` through `useMap`.
 *
 * @remarks
 * - The map region is drawn by plain code (`createMapRegion`) into an empty
 *   container that `chrome` receives, where the map goes, and it hands the
 *   region to `chrome` as well. The region holds the keyboard and long-press,
 *   implemented once against the adapter with the engine's own key handling
 *   turned off, and the engine itself.
 * - A new basemap is swapped in on the mounted engine, keeping the centre,
 *   zoom and bearing. This component and the chrome around it stay mounted.
 * - Part of the interface is fetched apart, once for the page. A map view
 *   renders nothing until that part has arrived, and `chrome` is not mounted
 *   before then, so every control is in the page when it is. This is not in
 *   `0.2.0` or any earlier release, where the empty map region is rendered at
 *   once.
 * - If that part cannot be loaded, the view shows a notice that the map could
 *   not start, in a region named as the map is, in place of anything it had
 *   drawn. It does the same when the part has not arrived after 30 seconds,
 *   because it has nothing else to show. With the notice the view announces it
 *   and calls `onEngineError` once, with an `interface-load-failed` error,
 *   from a layout effect as the notice mounts, so a placeholder removed there
 *   is never painted beside it. Reloading the page tries again. None of this
 *   is in `0.2.0` or any earlier release.
 * - No style attributes are written, so it works under `style-src 'self'`.
 *   `data-zoom` is written with `setAttribute` once the engine reports a zoom.
 * - The host fills its parent; the chrome owns its placement.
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
  // Only a view that is holding itself back has a limit to its wait.
  const gaveUp = useWaitedTooLong(
    elements.status === "loading",
    ELEMENTS_LOAD_TIMEOUT_MS,
  );
  const failed = gaveUp || elements.status === "failed";
  if (!failed && elements.status === "ready") {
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
