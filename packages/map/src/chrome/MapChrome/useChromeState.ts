// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { useLayoutEffect, useState } from "react";
import type { ChromeSession, ChromeState } from "./chromeSession";

/**
 * Reads a chrome session's state for whoever draws the chrome, and keeps the
 * session told what was drawn. It is the one place a session and React meet,
 * so the owner of the session calls it once and hands the state down.
 *
 * Plain state, not `useSyncExternalStore`, which renders synchronously: from
 * the session's ResizeObserver that render would run inside the observer's
 * loop and carry any update already pending (the readout losing its cursor
 * coordinates), and a slot it resized would be measured a frame late, after a
 * frame painted with the bottom row moved and the map key where it was. Set
 * from the observer, this state renders after the frame; set from a layout
 * effect, before paint. The chrome's own layout effects (a slot publishing the
 * sheet's edge, `attach`) run before this one, because they are in its
 * descendants, so the state is read once more as it subscribes.
 *
 * The session writes the properties that go with a state once it is drawn,
 * which `session.drawn` says, in the same commit as the attributes the state
 * gives. `modal` is told to the session here, so a sheet that opens or closes
 * is settled before the frame that draws it; the session starts with the value
 * it was made with.
 *
 * @param session - The session whose state to read.
 * @param modal - Whether the sheet is modal, which hides the tour card's slot.
 */
export function useChromeState(
  session: ChromeSession,
  modal: boolean,
): ChromeState {
  const [state, setState] = useState(session.getState);
  useLayoutEffect(() => {
    const unsubscribe = session.subscribe(() => {
      setState(session.getState());
    });
    setState(session.getState());
    return unsubscribe;
  }, [session]);
  useLayoutEffect(() => {
    session.drawn(state);
  }, [state, session]);
  useLayoutEffect(() => {
    session.setModal(modal);
  }, [modal, session]);
  return state;
}
