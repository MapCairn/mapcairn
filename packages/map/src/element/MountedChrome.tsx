// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import type { BasemapCatalogue, LatLng } from "@mapcairn/core";
import {
  useEffect,
  useLayoutEffect,
  useRef,
  useSyncExternalStore,
} from "react";
import type { ChromeSession, ChromeState } from "../chrome";
import { elementHost } from "../chrome/MapChrome/MapChrome.css";
import type { MapController } from "../controller/types";
import { useReadingDirection } from "../hooks/useReadingDirection";
import { useMap } from "../host";
import type { MapRegion } from "../host/mapRegion";
import { chromeIdsOf } from "../ids/chromeIds";
import { useScopedId } from "../ids/useScopedId";
import type { DataLayers } from "../layers";
import { useLoadedPrivateElements } from "../lit/usePrivateElements";
import { useSheetPartServices } from "../panels";
import {
  useMessages,
  usePreferences,
  useRoutingProvider,
  useSearchProvider,
  useSettings,
  useSuggestionProvider,
} from "../services";
import {
  type UseDirections,
  type UseDraw,
  type UseLocate,
  type UseMeasure,
  useDirectionsServiceReads,
} from "../tools";
import { useAnnounce } from "../ui";
import { createMountedChrome, type MountedChromeHandle } from "./chromeHandle";
import { type HostContent, useHostText } from "./hostText";
import type { SheetServices } from "./sheetServices";
import type { MapTool } from "./tools";

/** What the chrome of one mounted map reads and changes. */
export interface MountedChromeProps {
  /** The session that measures this map's chrome, which `MountedMap` owns. */
  readonly session: ChromeSession;
  /** The state of that session, as `MountedMap` read it. */
  readonly chromeState: ChromeState;
  /**
   * The map region, from `MapView`'s `chrome` render prop. It is drawn into
   * the box the chrome element draws for it, for as long as this chrome lasts,
   * and started once it has been.
   */
  readonly region: MapRegion;
  readonly controller: MapController;
  readonly basemaps: BasemapCatalogue;
  /** Whether the map is wrapped in the page's `main` landmark. */
  readonly mainLandmark: boolean;
  /** The element's container for the sheet's brand, which the host fills. */
  readonly brand: HTMLElement | undefined;
  /** The words and links the page gave. */
  readonly content: HostContent;
  /** Says a notice's button was pressed, for the page to act on. */
  readonly onNoticeAction: () => void;
  readonly tools: ReadonlySet<MapTool>;
  /** Whether the page gave layers, for the sheet's layers section. */
  readonly hasLayers: boolean;
  /** What the sheet's Layers and Shapes sections reach the page with. */
  readonly sheetServices: SheetServices;
  readonly layers: DataLayers;
  readonly measure: UseMeasure;
  readonly draw: UseDraw;
  readonly directions: UseDirections;
  readonly locate: UseLocate;
  /** Where the pointer is over the map, or null when it is not. */
  readonly cursor: LatLng | null;
  /** Says the pointer has left the map and the readout. */
  readonly onCursorLeave: () => void;
}

/**
 * The React side of one mounted map's chrome: it reads what the services and
 * sessions say with hooks and hands it to `createMountedChrome`, which draws
 * the chrome element and does the rest in plain code. Draws nothing until the
 * private elements have loaded.
 */
export function MountedChrome(props: MountedChromeProps) {
  const elements = useLoadedPrivateElements();
  if (elements.status !== "ready") {
    return null;
  }
  return <LoadedChrome {...props} tags={elements.value} />;
}

function LoadedChrome({
  tags,
  ...props
}: MountedChromeProps & {
  readonly tags: NonNullable<
    Extract<ReturnType<typeof useLoadedPrivateElements>, { status: "ready" }>
  >["value"];
}) {
  const map = useMap();
  const text = useHostText(props.content);
  const { settings } = useSettings();
  const preferences = usePreferences();
  const messages = useMessages();
  const routing = useRoutingProvider();
  const searchProvider = useSearchProvider();
  const suggestionProvider = useSuggestionProvider();
  const ids = chromeIdsOf(useScopedId("chrome"));
  const direction = useReadingDirection();
  const announce = useAnnounce();
  const sheetReads = {
    directions: useDirectionsServiceReads(),
    parts: useSheetPartServices(map.adapter),
  };
  const state = useSyncExternalStore(
    props.controller.subscribe,
    props.controller.getState,
    props.controller.getState,
  );
  // What the owner gave at the first draw is what the chrome keeps; a callback
  // that changes between renders is read through the latest props.
  const latest = useRef(props);
  latest.current = props;
  const host = useRef<HTMLSpanElement>(null);
  const handle = useRef<MountedChromeHandle | null>(null);
  const { session, region, controller } = props;

  useLayoutEffect(() => {
    const parent = host.current;
    if (parent === null) {
      return;
    }
    const chrome = createMountedChrome({
      tags,
      session,
      region,
      controller,
      basemaps: props.basemaps,
      mainLandmark: props.mainLandmark,
      brand: props.brand,
      content: props.content,
      onNoticeAction: () => latest.current.onNoticeAction(),
      tools: props.tools,
      hasLayers: props.hasLayers,
      sheetServices: props.sheetServices,
      onCursorLeave: () => latest.current.onCursorLeave(),
    });
    parent.append(chrome.element);
    handle.current = chrome;
    return () => {
      chrome.destroy();
      handle.current = null;
    };
  }, [
    tags,
    session,
    region,
    controller,
    props.basemaps,
    props.mainLandmark,
    props.brand,
    props.content,
    props.tools,
    props.hasLayers,
    props.sheetServices,
  ]);

  useLayoutEffect(() => {
    handle.current?.update({
      map,
      text,
      messages,
      announce,
      settings,
      preferences,
      routingCredits: routing?.credits,
      searchProvider,
      suggestionProvider,
      ids,
      direction,
      state,
      chromeState: props.chromeState,
      layers: props.layers,
      measure: props.measure,
      draw: props.draw,
      directions: props.directions,
      locate: props.locate,
      cursor: props.cursor,
      sheetReads,
    });
  });

  // After the effects of what is connected to the engine, which the owner's
  // `ready` promise relies on.
  // biome-ignore lint/correctness/useExhaustiveDependencies: a new chrome is made when these change, and the engine starts again with it.
  useEffect(() => {
    handle.current?.start();
  }, [
    tags,
    session,
    region,
    controller,
    props.basemaps,
    props.mainLandmark,
    props.brand,
    props.content,
    props.tools,
    props.hasLayers,
    props.sheetServices,
  ]);

  return <span ref={host} className={elementHost} />;
}
