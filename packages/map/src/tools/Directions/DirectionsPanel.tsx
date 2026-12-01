// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import type { Bounds, LatLng } from "@mapcairn/core";
import { useId, useMemo } from "react";
import { useReadingDirection } from "../../hooks/useReadingDirection";
import { PrivatePart } from "../../lit/PrivatePart";
import { useLoadedPrivateElements } from "../../lit/usePrivateElements";
import {
  useFormatMessage,
  useMessages,
  usePreferences,
  useSearchProvider,
  useSettings,
} from "../../services";
import { useAnyStandIn } from "../../services/standIns";
import { useAnnounce } from "../../ui/LiveRegion";
import * as styles from "./Directions.css";
import type { DirectionsPanelElement } from "./DirectionsPanelElement";
import { panelContent, panelStatus, stopsContent } from "./directionsContent";
import { placeSearchContent } from "./placeSearchContent";
import type { UseDirections } from "./useDirections";
import { useFreeCentre } from "./useFreeCentre";

/** Props for {@link DirectionsPanel}. */
export interface DirectionsPanelProps {
  /** The directions state and actions, from `useDirections`. */
  readonly directions: UseDirections;
  /** The dropped pin, offered as a stop, or null when there is none. */
  readonly pin: LatLng | null;
  /**
   * Returns the box to favour in the place search, usually the visible map.
   * Optional, and read once as each search starts. A host that passes it sends
   * that box to its geocoder with every search, which can show where the
   * person is, so its privacy text must say so.
   */
  readonly getBias?: () => Bounds | undefined;
  /**
   * What a request sends and to whom, shown under the buttons. Defaults to
   * the catalogue's `tools.directions.note`, which does not name the service.
   * A host names its routing service here.
   */
  readonly note?: string;
  /** The level of the group headings, one below the sheet's title. Defaults to 3. */
  readonly headingLevel?: 3 | 4;
}

/**
 * The directions tool's panel, for the sheet or side panel: the stops (added
 * by tapping the map, at the map centre, from a place search or from the
 * dropped pin, and reordered or removed with buttons), the way of travelling,
 * "Get route", the travel time areas and the result.
 *
 * The panel is drawn by a private element (`DirectionsPanelElement`). This
 * part reads the services and the map, looks up the words and passes the
 * actions on. It is absent until the private elements have loaded, which
 * `MapView` waits for before it draws anything.
 *
 * @remarks Every action a pointer can do has a button: adding a stop at the
 *   map centre stands in for a tap on the map, and Move up, Move down and
 *   Remove stand in for any drag. "Add stop at map centre" uses the middle of
 *   the part of the map the panel leaves free, which is where the crosshair is
 *   drawn. Results and failures are announced by the directions session
 *   that `useDirections` reads, so the panel's own text carries no live
 *   region. A request is sent only when a
 *   button asks for it, and the note under them says what goes where.
 */
export function DirectionsPanel({
  directions,
  pin,
  getBias,
  note,
  headingLevel = 3,
}: DirectionsPanelProps) {
  const { settings } = useSettings();
  const format = useFormatMessage();
  const messages = useMessages();
  const { t } = messages;
  const { reducedMotion } = usePreferences();
  const hasPlaceSearch = !useAnyStandIn("search");
  const centre = useFreeCentre();
  const direction = useReadingDirection();
  const searchProvider = useSearchProvider();
  const announce = useAnnounce();
  const idPrefix = useId();
  const elements = useLoadedPrivateElements();
  const { state, stops, mode } = directions;
  const full = !directions.canAddStop;
  const hasPin = pin !== null;
  // A new object would draw the panel again on every commit, so each set of
  // words is rebuilt only when what it depends on changes.
  const words = useMemo(
    () => panelContent(messages, format, note),
    [messages, format, note],
  );
  const stopsWords = useMemo(
    () => stopsContent(messages, stops, { full, hasPin }),
    [messages, stops, full, hasPin],
  );
  const searchWords = useMemo(() => placeSearchContent(messages), [messages]);
  const status = useMemo(
    () => panelStatus(messages, format, state, settings.units),
    [messages, format, state, settings.units],
  );

  const addAtCentre = () => {
    const position = centre.position();
    if (position) {
      directions.addStop(position);
    }
  };

  const addPin = () => {
    if (pin) {
      directions.addStop(pin, t("tools.directions.droppedPin", {}));
    }
  };

  if (elements.status !== "ready") {
    return null;
  }
  return (
    <PrivatePart<DirectionsPanelElement>
      tag={elements.value.directionsPanel}
      className={styles.elementHost}
      configure={(panel) => {
        panel.idPrefix = idPrefix;
        panel.headingLevel = headingLevel;
        panel.content = words;
        panel.stopsWords = stopsWords;
        panel.searchWords = hasPlaceSearch ? searchWords : null;
        panel.status = status;
        panel.state = state;
        panel.mode = mode;
        panel.direction = direction;
        panel.reducedMotion = reducedMotion;
        panel.searchProvider = searchProvider;
        panel.messages = messages;
        panel.announce = announce;
        panel.getBias = getBias;
        panel.addAtCentre = addAtCentre;
        panel.addPin = addPin;
        panel.moveStop = directions.moveStop;
        panel.removeStop = directions.removeStop;
        panel.addStop = directions.addStop;
        panel.setMode = directions.setMode;
        panel.requestRoute = directions.requestRoute;
        panel.requestArea = directions.requestArea;
        panel.retry = directions.retry;
        panel.cancel = directions.cancel;
        panel.clear = directions.clear;
      }}
    />
  );
}
