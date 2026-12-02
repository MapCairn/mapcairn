// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { useSyncExternalStore } from "react";

/** The part of a framework-free session that a reader needs. */
export interface ObservableSession<Snapshot> {
  readonly getSnapshot: () => Snapshot;
  readonly subscribe: (listener: () => void) => () => void;
}

/**
 * Reads a session that something else made and keeps. It subscribes while the
 * component is mounted and never starts or stops the session.
 */
export function useSessionSnapshot<Snapshot>(
  session: ObservableSession<Snapshot>,
): Snapshot {
  return useSyncExternalStore(
    session.subscribe,
    session.getSnapshot,
    session.getSnapshot,
  );
}
