// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { type ReactNode, useLayoutEffect, useRef } from "react";
import type { SlotName } from "./chromeMeasure";
import type { ChromeSession, ChromeState } from "./chromeSession";
import * as styles from "./MapChrome.css";

/** Props for {@link MapChrome}. */
export interface MapChromeProps {
  /** The session that measures this chrome. Its owner reads it with `useChromeState`; this chrome tells it what it drew. */
  readonly session: ChromeSession;
  /** The state the session is in, as `useChromeState` read it. */
  readonly state: ChromeState;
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
  /**
   * True while the sheet is modal: everything but the sheet becomes `inert`.
   * The chrome tells the session the same, so the inert groups and the tour
   * card's hidden slot (`state.tourHidden`) never disagree.
   */
  readonly modal: boolean;
  /**
   * Whether the map is wrapped in the page's `main` landmark. Defaults to
   * true. Turn it off when the page has its own `main` or holds more than one
   * map, because a page has one `main` landmark; the map is then wrapped in a
   * plain element.
   */
  readonly mainLandmark?: boolean;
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
 *   the session's owner reads and hands to the parts that need it, and sets the
 *   `chromeVars` on the root with CSSOM: never a `style` attribute, because
 *   production CSP is `style-src 'self'`.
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
 * - Before the first measurement the layout is the
 *   bottom sheet, the narrow-screen default.
 */
export function MapChrome({
  session,
  state,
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
}: MapChromeProps) {
  const Background = mainLandmark ? "main" : "div";
  const rootRef = useRef<HTMLDivElement>(null);

  // Reading the state is the session owner's (`useChromeState`). This runs
  // first, because it is in a descendant of the owner, and the owner reads the
  // state once more as it subscribes.
  useLayoutEffect(() => {
    const root = rootRef.current;
    return root ? session.attach(root) : undefined;
  }, [session]);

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
  // The session writes what goes with a state once it is told it was drawn,
  // in this commit with the attributes the state gives, and the sheet's
  // modality is told before the frame that draws a sheet that opens or closes.
  useLayoutEffect(() => {
    session.drawn(state);
  }, [state, session]);
  useLayoutEffect(() => {
    session.setModal(modal);
  }, [modal, session]);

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
    <div
      ref={rootRef}
      data-chrome-root=""
      data-testid="map-chrome"
      data-layout={state.layout}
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
          inert={state.tourHidden}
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
  );
}
