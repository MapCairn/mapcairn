// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import {
  type ReactNode,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useLatestRef } from "../../hooks/useLatestRef";
import { usePreferences } from "../../services";
import { ChromeLayoutProvider, type ChromeLayoutValue } from "../layoutContext";
import type { SlotName } from "./chromeMeasure";
import { createChromeSession } from "./chromeSession";
import { ChromeSurfaceContext, type ChromeSurfaceValue } from "./chromeSurface";
import * as styles from "./MapChrome.css";

/** Props for {@link MapChrome}. */
export interface MapChromeProps {
  /** The map, drawn full-bleed behind everything inside the `main` landmark. */
  readonly background: ReactNode;
  /** Search pill. */
  readonly topStart?: ReactNode;
  /** Compass, main control group and zoom group (`EndStack`). */
  readonly endStack?: ReactNode;
  /** Scale bar, cursor coordinates and zoom level (`MapReadout`). */
  readonly bottomStart?: ReactNode;
  /** Attribution. */
  readonly bottomEnd?: ReactNode;
  /** Measure toolbar, toasts and the tile-error banner. */
  readonly bottomCentre?: ReactNode;
  /**
   * The first-visit tour card. It sits in the free space at the top of the
   * map: under the search pill on a narrow screen, and between the search
   * column and the end stack in the panel layout. It hides, like the bottom
   * slots, while the sheet is at full, and while the bottom row, lifted above
   * the sheet or a toolbar, would run into it.
   */
  readonly tour?: ReactNode;
  /**
   * In the panel layout, whether the tour card sits against the search
   * column and panel (`"start"`, the default) or against the end stack.
   */
  readonly tourSide?: "start" | "end";
  /**
   * The key to the layers that are on (`MapKey`). It sits above the scale
   * bar, rides above the sheet or beside the side panel with it, is as tall
   * as the room under the search pill allows, and hides when there is no room
   * for its chip, while the credits are open, and at the full detent. A
   * prop named `key` would be React's own, so it is `mapKey`.
   */
  readonly mapKey?: ReactNode;
  /**
   * The `Sheet` (bottom sheet or side panel). Rendered outside every inert
   * group, so it stays operable while the rest of the chrome is inert.
   */
  readonly sheet?: ReactNode;
  /** True while the sheet is modal: everything but the sheet becomes `inert`. */
  readonly modal: boolean;
  /**
   * Whether the map is wrapped in the page's `main` landmark. Defaults to
   * true. Turn it off when the page has its own `main` or holds more than one
   * map, because a page has one `main` landmark; the map is then wrapped in a
   * plain element.
   */
  readonly mainLandmark?: boolean;
  /** Called when the measured container size changes. */
  readonly onViewportChange?: (viewport: {
    readonly width: number;
    readonly height: number;
  }) => void;
}

/**
 * The one owner of everything floating over the map. It draws the map
 * full-bleed inside `main` and lays the slots out with flow layout. A
 * `ChromeSession` (`chromeSession.ts`, with no framework) measures the slots
 * and keeps the bottom slots clear of the sheet, the side panel and the
 * measure toolbar.
 *
 * @remarks
 * - DOM order is reading order: top-start, tour, end-stack, the sheet, the map
 *   (`main`), the map key, then bottom-start, bottom-centre and bottom-end.
 *   The app renders the skip link before this component and the page's h1
 *   itself.
 * - While `modal`, every group except the sheet gets `inert`. That is one
 *   inert attribute per group rather than one wrapper, because the sheet sits
 *   between the groups in reading order.
 * - The container ignores the pointer; each slot takes it back, so the map
 *   stays draggable in every gap. Every slot wrapper has `data-chrome` with
 *   its slot name; the sheet carries its own `data-chrome="sheet"`.
 * - The session's observer measures the container (which already reflects the
 *   visual viewport) and the slots. From that it chooses the layout, which
 *   this component gives `ChromeLayoutProvider` with the viewport and the
 *   pointer preference, and sets the `chromeVars` on the root with CSSOM:
 *   never a `style` attribute, because production CSP is `style-src 'self'`.
 * - The sheet publishes its top edge (`publishSheetTop`) and detent, and the
 *   side panel its right edge, to the session. Whatever is shown in
 *   bottom-centre, a toolbar first, is an obstruction too, measured from its
 *   slot. `computeBottomSlotLayout` turns these into the lift and shift of the
 *   bottom slots, which hide at the full detent.
 * - The bottom row rides above the sheet with a `transform`, which slides, and
 *   above the bottom-centre slot with the separate `translate` property
 *   (`bottomStartRaise`, `bottomEndRaise` and `mapKeyRaise`, each zero for a slot
 *   that shares no width with the bottom-centre slot), which does not, and which
 *   the session's observer sets in its own callback. A toolbar that changes
 *   height therefore never has the row over it, in any frame, with motion or
 *   without.
 * - Before the first measurement (and in server rendering) the layout is the
 *   bottom sheet, the narrow-screen default.
 */
export function MapChrome({
  background,
  topStart,
  endStack,
  bottomStart,
  bottomEnd,
  bottomCentre,
  tour,
  tourSide = "start",
  mapKey,
  sheet,
  modal,
  mainLandmark = true,
  onViewportChange,
}: MapChromeProps) {
  const Background = mainLandmark ? "main" : "div";
  const rootRef = useRef<HTMLDivElement>(null);
  const { finePointer } = usePreferences();
  const [session] = useState(() => createChromeSession({ modal }));
  const [state, setState] = useState(session.getState);
  // Plain state, not `useSyncExternalStore`, which renders synchronously: from
  // the session's ResizeObserver that render would run inside the observer's
  // loop and carry any update already pending (the readout losing its cursor
  // coordinates), and a slot it resized would be measured a frame late, after
  // a frame painted with the bottom row moved and the map key where it was.
  // Set from the observer, this state renders after the frame; set from a
  // layout effect, before paint. A slot's own layout effect runs before this
  // one and can publish first, so the state is read once more as it
  // subscribes.
  useLayoutEffect(() => {
    const unsubscribe = session.subscribe(() => {
      setState(session.getState());
    });
    setState(session.getState());
    return unsubscribe;
  }, [session]);

  // The session writes the properties that go with a state once it is drawn,
  // in the same commit as the attributes and contexts below.
  useLayoutEffect(() => {
    session.drawn(state);
  }, [state, session]);

  useLayoutEffect(() => {
    const root = rootRef.current;
    return root ? session.attach(root) : undefined;
  }, [session]);

  useLayoutEffect(() => {
    session.setModal(modal);
  }, [modal, session]);

  // A new layout changes the grid, which can move slots without resizing
  // any of them, so nothing would report it.
  // biome-ignore lint/correctness/useExhaustiveDependencies: the layout is the trigger; the measurement reads the DOM it produced.
  useLayoutEffect(() => {
    session.update();
  }, [state.layout, session]);

  // A slot that comes or goes can move another without resizing it (the row a
  // toolbar made taller shrinks back), and the measurement a slot's ref makes
  // as it leaves still sees it in the page, so measure once the page has
  // updated. On the reference site `mapKey == null` is never true, because
  // `<MapKey />` is always an element, so the map key's own resize is what
  // re-measures it.
  const presence = [
    topStart,
    tour,
    mapKey,
    endStack,
    bottomStart,
    bottomCentre,
    bottomEnd,
  ]
    .map((content) => (content == null ? "-" : "+"))
    .join("");
  const measuredPresence = useRef(presence);
  useLayoutEffect(() => {
    if (measuredPresence.current !== presence) {
      measuredPresence.current = presence;
      session.update();
    }
  }, [presence, session]);

  const { width, height, measured } = state;
  const viewport = useMemo(() => ({ width, height }), [width, height]);
  const onViewportChangeRef = useLatestRef(onViewportChange);
  useEffect(() => {
    if (measured) {
      onViewportChangeRef.current?.(viewport);
    }
  }, [viewport, measured, onViewportChangeRef]);

  const { layout, panelEdge, mapKeyClearance } = state;
  const layoutValue = useMemo<ChromeLayoutValue>(
    () => ({
      layout,
      viewport,
      finePointer,
      panelEdge,
      mapKeyClearance,
      publishSheetTop: session.publishSheetTop,
    }),
    [layout, viewport, finePointer, panelEdge, mapKeyClearance, session],
  );
  const { endStackMaxHeight, endStackZoomHeight, tourHidden } = state;
  const surfaceValue = useMemo<ChromeSurfaceValue>(
    () => ({
      publishSheetDetent: session.publishSheetDetent,
      publishPanelEdge: session.publishPanelEdge,
      endStackMaxHeight,
      endStackZoomHeight,
      tourHidden,
    }),
    [endStackMaxHeight, endStackZoomHeight, tourHidden, session],
  );

  const slot = (
    name: SlotName,
    className: string,
    content: ReactNode | undefined,
  ) =>
    content == null ? null : (
      <div
        ref={session.slotRef(name)}
        data-chrome={name}
        className={className}
        inert={modal}
      >
        {content}
      </div>
    );

  return (
    <ChromeLayoutProvider value={layoutValue}>
      <ChromeSurfaceContext.Provider value={surfaceValue}>
        <div
          ref={rootRef}
          data-chrome-root=""
          data-testid="map-chrome"
          data-layout={layout}
          data-hide-bottom={state.hideBottom ? "true" : "false"}
          className={styles.root}
        >
          {slot("top-start", styles.topStart, topStart)}
          {tour == null ? null : (
            <div
              ref={session.slotRef("tour")}
              data-chrome="tour"
              data-side={tourSide}
              data-crowded={state.tourCrowded ? "true" : "false"}
              className={styles.tour}
              inert={tourHidden}
            >
              {tour}
            </div>
          )}
          {slot("end-stack", styles.endStack, endStack)}
          {sheet}
          <Background className={styles.background} inert={modal}>
            {background}
          </Background>
          {mapKey == null ? null : (
            <div
              ref={session.slotRef("map-key")}
              data-chrome="map-key"
              data-crowded={state.mapKeyCrowded ? "true" : "false"}
              className={styles.mapKey}
              inert={modal || state.mapKeyCrowded}
            >
              {mapKey}
            </div>
          )}
          {slot("bottom-start", styles.bottomStart, bottomStart)}
          {slot("bottom-centre", styles.bottomCentre, bottomCentre)}
          {slot("bottom-end", styles.bottomEnd, bottomEnd)}
        </div>
      </ChromeSurfaceContext.Provider>
    </ChromeLayoutProvider>
  );
}
