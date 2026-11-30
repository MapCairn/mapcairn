// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import {
  announceLocationError,
  announceLocationFound,
  LocationError,
  type LocationErrorKind,
  type LocationFix,
  type LocationProvider,
  type Message,
  message,
  PortAbortError,
  type UnitSystem,
} from "@mapcairn/core";
import type { Announce } from "../../ui/LiveRegion";

/** What is shown while a fix is being found, as a message to format. */
const LOCATING_MESSAGE = message("tools.locate.locating", {});

/** Where a locate request stands. */
export type LocateState = "idle" | "locating" | "found" | "error";

/** What a locate session holds. Replaced, never changed, so a change can be seen by identity. */
export interface LocateSnapshot {
  /** Whether a request is idle, running, has found a fix or failed. */
  readonly state: LocateState;
  /** The latest fix. Set only while `state` is `found`. */
  readonly fix: LocationFix | null;
  /** Why the last request failed. Set only while `state` is `error`. */
  readonly error: LocationErrorKind | null;
  /** The visible status text for `state`: empty when idle. */
  readonly message: string;
}

/**
 * What a locate session reads each time it needs it, so a caller can hand over
 * the latest value (a provider, the units, a catalogue) without rebuilding the
 * session.
 */
export interface LocateSessionInputs {
  /** The provider that finds a fix. */
  readonly provider: () => LocationProvider;
  /** Speaks a message through the app-wide announcer. */
  readonly announce: () => Announce;
  /** Words a message in the current language. */
  readonly format: () => (message: Message) => string;
  /** The units an accuracy is worded in, read when the fix arrives. */
  readonly units: () => UnitSystem;
  /** Passed to the provider, which decides its own default when absent. */
  readonly timeoutMs: () => number | undefined;
  /** Whether an error is announced, or left to an alert the app shows. */
  readonly announceErrors: () => boolean;
}

/** A locate request that can be observed, and with it the state it moves through. */
export interface LocateSession {
  /** The current snapshot; the same object until the state changes. */
  readonly getSnapshot: () => LocateSnapshot;
  /** Calls `listener` after each change. Returns how to stop. */
  readonly subscribe: (listener: () => void) => () => void;
  /** Asks the provider for a fix, cancelling a request in flight. */
  readonly locate: () => void;
  /** Cancels a request in flight and returns to idle, dropping a result or an error. */
  readonly cancel: () => void;
  /** Aborts a request in flight without changing the snapshot; the session stays usable. */
  readonly dispose: () => void;
}

const IDLE: LocateSnapshot = {
  state: "idle",
  fix: null,
  error: null,
  message: "",
};

/**
 * Finds the user's location through a `LocationProvider`, one request at a
 * time. Each request has its own `AbortController`, aborted by a newer
 * request, by `cancel` and by `dispose`; an aborted request never changes the
 * snapshot or announces anything. A fix is announced politely; an error is
 * announced assertively unless `announceErrors` says the app shows it itself.
 * Nothing here reads React or the DOM.
 */
export function createLocateSession(
  inputs: LocateSessionInputs,
): LocateSession {
  const listeners = new Set<() => void>();
  let snapshot = IDLE;
  let controller: AbortController | null = null;

  function show(next: LocateSnapshot): void {
    snapshot = next;
    for (const listener of [...listeners]) {
      listener();
    }
  }

  function abort(): void {
    controller?.abort();
    controller = null;
  }

  function found(fix: LocationFix): void {
    const said = announceLocationFound(fix.accuracyMetres, inputs.units());
    show({
      state: "found",
      fix,
      error: null,
      message: inputs.format()(said),
    });
    inputs.announce()(said);
  }

  function failed(failure: unknown): void {
    const kind: LocationErrorKind =
      failure instanceof LocationError ? failure.kind : "unavailable";
    const said = announceLocationError(kind);
    show({
      state: "error",
      fix: null,
      error: kind,
      message: inputs.format()(said),
    });
    if (inputs.announceErrors()) {
      inputs.announce()(said, { priority: "assertive" });
    }
  }

  return {
    getSnapshot: () => snapshot,
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    locate() {
      abort();
      const own = new AbortController();
      controller = own;
      show({
        state: "locating",
        fix: null,
        error: null,
        message: inputs.format()(LOCATING_MESSAGE),
      });
      inputs
        .provider()
        .locate({ signal: own.signal, timeoutMs: inputs.timeoutMs() })
        .then(
          (fix) => {
            if (!own.signal.aborted) {
              found(fix);
            }
          },
          (failure: unknown) => {
            if (!own.signal.aborted && !(failure instanceof PortAbortError)) {
              failed(failure);
            }
          },
        );
    },
    cancel() {
      abort();
      show(IDLE);
    },
    dispose: abort,
  };
}
