// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import {
  announcePinCleared,
  announcePinDropped,
  clearPin,
  dropPin,
  type LatLng,
  type Message,
} from "@mapcairn/core";
import type { Surfaces } from "./surfaces";

/**
 * The pin on one map. A dropped pin opens its place in the sheet, unless a
 * tool that takes the map's taps keeps the surface to itself.
 */
export function createPin(
  surfaces: Surfaces,
  announce: (message: Message) => void,
) {
  let position: LatLng | null = null;
  let focusRequest = 0;
  /** Opens the pin's card, unless a tool that takes the map's taps is open. */
  const openCard = (): void => {
    surfaces.dispatch(dropPin());
    if (surfaces.current().surface === "pin") {
      surfaces.openPanelAtHalf();
      focusRequest += 1;
    }
  };
  return {
    drop: (at: LatLng): void => {
      position = at;
      openCard();
      announce(announcePinDropped(at));
    },
    place: (at: LatLng): void => {
      position = at;
    },
    show: (): void => {
      if (position !== null) {
        openCard();
      }
    },
    clear: (): void => {
      position = null;
      if (surfaces.current().surface === "pin") {
        surfaces.closeExplicitly(clearPin());
      } else {
        surfaces.dispatch(clearPin());
      }
      announce(announcePinCleared());
    },
    /** Whether a pin is on the map. */
    placed: (): boolean => position !== null,
    view: () => ({ pin: position, pinFocusRequest: focusRequest }),
  };
}
