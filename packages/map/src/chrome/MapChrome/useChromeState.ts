// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { useLayoutEffect, useState } from "react";
import type { ChromeSession, ChromeState } from "./chromeSession";

/**
 * Reads a chrome session's state into React state, for whoever needs what the
 * chrome measured: the owner of the session, which hands it to the parts
 * drawn beside the chrome. It only reads. The one that draws the chrome
 * (`MapChrome`) tells the session which state it drew (`drawn`) and whether
 * the sheet is modal (`setModal`), so there is one writer of each however
 * many readers there are.
 *
 * Plain state, not `useSyncExternalStore`, which renders synchronously: from
 * the session's ResizeObserver that render would run inside the observer's
 * loop and carry any update already pending (the readout losing its cursor
 * coordinates), and a slot it resized would be measured a frame late, after a
 * frame painted with the bottom row moved and the map key where it was. The
 * session tells a measured change from a task after the frame, and a change a
 * surface publishes at once, which sets this state in a layout effect, before
 * paint. The chrome's own layout effects (a slot publishing the sheet's edge,
 * `attach`) run before this one, because they are in its descendants, so the
 * state is read once more as it subscribes.
 *
 * @param session - The session whose state to read.
 */
export function useChromeState(session: ChromeSession): ChromeState {
  const [state, setState] = useState(session.getState);
  useLayoutEffect(() => {
    const unsubscribe = session.subscribe(() => {
      setState(session.getState());
    });
    setState(session.getState());
    return unsubscribe;
  }, [session]);
  return state;
}
