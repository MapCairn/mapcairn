// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import {
  type Bounds,
  formatMessage,
  type LatLng,
  type Message,
  type ReadingDirection,
  type SearchProvider,
  type UnitSystem,
} from "@mapcairn/core";
import { memoLast } from "../../lit/memoLast";
import type { PartBinding } from "../../panels/SheetContent/partBinding";
import type { DirectionsPanelElement } from "./DirectionsPanelElement";
import {
  type PanelContent,
  type PanelStatus,
  panelContent,
  panelStatus,
  type StopsContent,
  stopsContent,
} from "./directionsContent";
import type { DirectionsView } from "./directionsView";
import {
  type PlaceSearchContent,
  placeSearchContent,
} from "./placeSearchContent";

/** What the Directions panel is drawn from. */
export interface DirectionsPanelInputs {
  /** The directions state and actions, from `readDirections`. */
  readonly directions: DirectionsView;
  /** The dropped pin, offered as a stop, or null when there is none. */
  readonly pin: LatLng | null;
  /**
   * Returns the box to favour in the place search, usually the visible map.
   * Read once as each search starts. A host that passes it sends that box to
   * its geocoder with every search, which can show where the person is, so its
   * privacy text must say so.
   */
  readonly getBias?: () => Bounds | undefined;
  /**
   * What a request sends and to whom, shown under the buttons, in place of the
   * catalogue's `tools.directions.note`, which does not name the service. A
   * host names its routing service here.
   */
  readonly note?: string;
  /** The level of the group headings, one below the sheet's title. */
  readonly headingLevel: 3 | 4;
  /** The units distances are shown in. */
  readonly units: UnitSystem;
  /** The place in the middle of the free part of the map, read when asked, or null before the map has mounted. */
  readonly centre: () => LatLng | null;
  /** The reading direction of the page. */
  readonly direction: ReadingDirection;
  /** Whether the person prefers reduced motion. */
  readonly reducedMotion: boolean;
  /** What the place search asks. */
  readonly searchProvider: SearchProvider;
  /** Whether the device says it is online, which words a place search that got no answer. */
  readonly online?: boolean;
  /** Whether the search provider is more than a stand-in. Without one there is no place search. */
  readonly hasPlaceSearch: boolean;
}

/**
 * Hands the Directions panel's element its words, state and actions. A new
 * object would draw the panel again, so each set of words is rebuilt only when
 * what it comes from changes. The heading id of the context starts every id
 * inside the panel.
 */
export function createDirectionsPanelBinding(): PartBinding<
  DirectionsPanelElement,
  DirectionsPanelInputs
> {
  const wordsMemo = memoLast<PanelContent>();
  const stopsMemo = memoLast<StopsContent>();
  const searchMemo = memoLast<PlaceSearchContent>();
  const statusMemo = memoLast<PanelStatus>();
  return {
    draw(panel, inputs, { headingId, messages, announce }) {
      const { directions, pin, note, units } = inputs;
      const { state, stops, mode } = directions;
      const full = !directions.canAddStop;
      const hasPin = pin !== null;
      const format = (message: Message) => formatMessage(messages, message);
      panel.idPrefix = headingId;
      panel.headingLevel = inputs.headingLevel;
      panel.content = wordsMemo([messages, note], () =>
        panelContent(messages, format, note),
      );
      panel.stopsWords = stopsMemo([messages, stops, full, hasPin], () =>
        stopsContent(messages, stops, { full, hasPin }),
      );
      const searchWords = searchMemo([messages], () =>
        placeSearchContent(messages),
      );
      panel.searchWords = inputs.hasPlaceSearch ? searchWords : null;
      panel.status = statusMemo([messages, state, units], () =>
        panelStatus(messages, format, state, units),
      );
      panel.state = state;
      panel.mode = mode;
      panel.direction = inputs.direction;
      panel.reducedMotion = inputs.reducedMotion;
      panel.searchProvider = inputs.searchProvider;
      panel.online = inputs.online;
      panel.messages = messages;
      panel.announce = announce;
      panel.getBias = inputs.getBias;
      panel.addAtCentre = () => {
        const position = inputs.centre();
        if (position) {
          directions.addStop(position);
        }
      };
      panel.addPin = () => {
        if (pin) {
          directions.addStop(
            pin,
            messages.t("tools.directions.droppedPin", {}),
          );
        }
      };
      panel.moveStop = directions.moveStop;
      panel.removeStop = directions.removeStop;
      panel.addStop = directions.addStop;
      panel.setMode = directions.setMode;
      panel.requestRoute = directions.requestRoute;
      panel.requestArea = directions.requestArea;
      panel.canFindAreas = directions.canFindAreas;
      panel.retry = directions.retry;
      panel.cancel = directions.cancel;
      panel.clear = directions.clear;
    },
  };
}
