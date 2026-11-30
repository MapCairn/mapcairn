// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import type {
  LocationErrorKind,
  LocationFix,
  UnitSystem,
} from "@mapcairn/core";
import { useEffect, useState, useSyncExternalStore } from "react";
import { useLatestRef } from "../../hooks/useLatestRef";
import { useFormatMessage, useLocationProvider } from "../../services/hooks";
import { useAnnounce } from "../../ui/LiveRegion";
import { createLocateSession, type LocateState } from "./locateSession";

export type { LocateState } from "./locateSession";

/** Options for {@link useLocate}. */
export interface UseLocateOptions {
  /** Passed to the provider, which decides its own default when absent. */
  readonly timeoutMs?: number;
  /**
   * Whether to announce errors through the announcer. Defaults to true. Pass
   * false when the app shows `message` in an error `StatusMessage`, which is
   * an alert itself, so the error is spoken once. A fix is always announced.
   */
  readonly announceErrors?: boolean;
}

/** What {@link useLocate} returns. */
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
 * Finds the user's location through the services' `LocationProvider`, one
 * request at a time. Each request has its own `AbortController`, aborted by
 * a newer request, by `cancel` and on unmount; a cancelled request never
 * changes state or announces anything.
 *
 * The outcome is announced through the app-wide announcer, and `message`
 * carries the same wording for the visible status.
 * @remarks Announcing and showing the same error means a screen reader may
 *   hear it twice if the app puts `message` in an alert `StatusMessage`;
 *   pass `announceErrors: false` in that case.
 */
export function useLocate(
  units: UnitSystem,
  { timeoutMs, announceErrors = true }: UseLocateOptions = {},
): UseLocate {
  const providerRef = useLatestRef(useLocationProvider());
  const announceRef = useLatestRef(useAnnounce());
  const formatRef = useLatestRef(useFormatMessage());
  const unitsRef = useLatestRef(units);
  const timeoutRef = useLatestRef(timeoutMs);
  const announceErrorsRef = useLatestRef(announceErrors);
  const [session] = useState(() =>
    createLocateSession({
      provider: () => providerRef.current,
      announce: () => announceRef.current,
      format: () => formatRef.current,
      units: () => unitsRef.current,
      timeoutMs: () => timeoutRef.current,
      announceErrors: () => announceErrorsRef.current,
    }),
  );
  const snapshot = useSyncExternalStore(
    session.subscribe,
    session.getSnapshot,
    session.getSnapshot,
  );

  useEffect(() => session.dispose, [session]);

  return {
    state: snapshot.state,
    fix: snapshot.fix,
    error: snapshot.error,
    message: snapshot.message,
    locate: session.locate,
    cancel: session.cancel,
  };
}
