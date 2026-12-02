// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import type { LocationErrorKind, LocationFix } from "@mapcairn/core";
import { useSessionSnapshot } from "../../hooks/useSessionSnapshot";
import type { LocateSession, LocateState } from "./locateSession";

export type { LocateState } from "./locateSession";

/** What {@link useLocateOf} returns. */
export interface UseLocate {
  /** Whether a request is idle, running, has found a fix or failed. */
  readonly state: LocateState;
  /** The latest fix. Set only while `state` is `found`. */
  readonly fix: LocationFix | null;
  /** Why the last request failed. Set only while `state` is `error`. */
  readonly error: LocationErrorKind | null;
  /**
   * Visible status text for the app to show in a `StatusMessage`: empty when
   * idle, "Finding your location..." while locating, the accuracy when found
   * and what went wrong, with a next step, on an error. The text for an error
   * must stay on screen until the user dismisses it.
   */
  readonly message: string;
  /**
   * Asks for the user's location. Call it only from a user action, such as a
   * click on "Locate me": the browser may show a permission prompt. A second
   * call cancels the first.
   */
  readonly locate: () => void;
  /**
   * Cancels a request in flight and returns to `idle`. Calling it after a
   * result or an error also returns to `idle`, which is how the app dismisses
   * the status message.
   */
  readonly cancel: () => void;
}

/**
 * Reads the person's location from a `LocateSession` that the map's mount
 * makes and keeps. The session finds it through the services'
 * `LocationProvider`, one request at a time, aborts a request that a newer
 * one, `cancel` or the map's removal replaces, and announces a fix. It leaves
 * an error to the map's banner, so a screen reader hears it once.
 */
export function useLocateOf(session: LocateSession): UseLocate {
  const snapshot = useSessionSnapshot(session);
  return {
    state: snapshot.state,
    fix: snapshot.fix,
    error: snapshot.error,
    message: snapshot.message,
    locate: session.locate,
    cancel: session.cancel,
  };
}
