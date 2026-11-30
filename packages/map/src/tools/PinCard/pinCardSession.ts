// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import {
  announceAddressError,
  announceAddressFound,
  announceAddressNotFound,
  announceCopied,
  type ClipboardPort,
  formatLatLng,
  type LatLng,
  roundForLookup,
  type SearchProvider,
  type SearchResult,
} from "@mapcairn/core";
import type { Announce } from "../../ui/LiveRegion";

/** Where the address lookup for the pin stands. */
export type AddressState =
  | { readonly status: "idle" }
  | { readonly status: "loading" }
  | { readonly status: "found"; readonly text: string }
  | { readonly status: "none" }
  | { readonly status: "error" };

/** Where the last copy of the coordinates stands. */
export type CopyStatus = "idle" | "copied" | "failed";

/** What a pin card session holds. Replaced, never changed, so a change can be seen by identity. */
export interface PinCardSnapshot {
  /** The pin these answers are for, or null while there is none. */
  readonly position: LatLng | null;
  /** Where the address lookup stands. It is `idle` until `lookUp` is called. */
  readonly address: AddressState;
  /** The result of the last copy, which is `idle` before one. */
  readonly copy: CopyStatus;
}

/**
 * What a pin card session reads each time it needs it, so a caller can hand
 * over the latest value (a provider, the pin) without rebuilding the session.
 */
export interface PinCardSessionInputs {
  /** Where the pin is, or null while there is none. */
  readonly position: () => LatLng | null;
  /** The provider that looks an address up. */
  readonly search: () => SearchProvider;
  /** The clipboard the coordinates are written to. */
  readonly clipboard: () => ClipboardPort;
  /** Speaks a message through the app-wide announcer. */
  readonly announce: () => Announce;
}

/** The pin card's address lookup and copy, and what each says aloud. */
export interface PinCardSession {
  /** The current snapshot; the same object until something changes. */
  readonly getSnapshot: () => PinCardSnapshot;
  /** Calls `listener` after each change. Returns how to stop. */
  readonly subscribe: (listener: () => void) => () => void;
  /**
   * Sends the pin's position, rounded to about 11 m, to the search provider.
   * Calling it again aborts a lookup still in flight and starts a new one.
   * Nothing is sent until it is called, because the position leaves the device.
   */
  readonly lookUp: () => void;
  /** Writes the pin's coordinates to the clipboard and says whether it worked. */
  readonly copy: () => Promise<void>;
  /**
   * Called once the card has drawn `address`, a found address or "no address".
   * It says that result aloud, unless `focused` is true because focus went to
   * it, which a screen reader reads. Any other state says nothing.
   */
  readonly addressShown: (address: AddressState, focused: boolean) => void;
  /**
   * Goes back to not looked up and not copied for the pin as it is now, and
   * drops a lookup or a copy still in flight. Call it when the pin moves, goes
   * or comes back.
   */
  readonly reset: () => void;
  /** Drops a lookup or a copy still in flight; nothing more is said. */
  readonly dispose: () => void;
}

/** Joins a place's label and secondary label into one address line. */
function addressLine(result: SearchResult): string {
  return result.secondaryLabel
    ? `${result.label}, ${result.secondaryLabel}`
    : result.label;
}

function samePlace(a: LatLng | null, b: LatLng | null): boolean {
  if (a === null || b === null) {
    return a === b;
  }
  return a.lat === b.lat && a.lng === b.lng;
}

/**
 * The snapshot for a pin at `position`: the snapshot itself when it was made
 * for that place, and an idle one when it was made for another, so a render
 * that comes before the session is reset never shows an answer for the wrong
 * pin.
 */
export function snapshotAt(
  snapshot: PinCardSnapshot,
  position: LatLng | null,
): PinCardSnapshot {
  return samePlace(snapshot.position, position)
    ? snapshot
    : { position, address: { status: "idle" }, copy: "idle" };
}

/**
 * The state of one pin card: the address lookup and the copy of the
 * coordinates. A lookup has its own `AbortController`, aborted by a newer
 * lookup, by `reset` and by `dispose`; a lookup or a copy that was dropped
 * never changes the snapshot or says anything. Nothing here reads React or the
 * DOM.
 */
export function createPinCardSession(
  inputs: PinCardSessionInputs,
): PinCardSession {
  const listeners = new Set<() => void>();
  const idle = (): PinCardSnapshot => ({
    position: inputs.position(),
    address: { status: "idle" },
    copy: "idle",
  });
  let snapshot = idle();
  let controller: AbortController | null = null;
  let copyRequest = 0;

  function publish(next: PinCardSnapshot): void {
    snapshot = next;
    for (const listener of [...listeners]) {
      listener();
    }
  }

  function show(next: Partial<Pick<PinCardSnapshot, "address" | "copy">>) {
    publish({ ...snapshotAt(snapshot, inputs.position()), ...next });
  }

  function drop(): void {
    controller?.abort();
    controller = null;
    copyRequest += 1;
  }

  function settleAddress(own: AbortController, address: AddressState): void {
    if (own.signal.aborted) {
      return;
    }
    show({ address });
    if (address.status === "error") {
      inputs.announce()(announceAddressError(), { priority: "assertive" });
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
    lookUp() {
      const position = inputs.position();
      if (position === null) {
        return;
      }
      controller?.abort();
      const own = new AbortController();
      controller = own;
      show({ address: { status: "loading" } });
      inputs
        .search()
        .reverse(roundForLookup(position), { signal: own.signal })
        .then(
          (result) =>
            settleAddress(
              own,
              result === null
                ? { status: "none" }
                : { status: "found", text: addressLine(result) },
            ),
          () => settleAddress(own, { status: "error" }),
        );
    },
    async copy() {
      const position = inputs.position();
      if (position === null) {
        return;
      }
      copyRequest += 1;
      const request = copyRequest;
      const result = await inputs.clipboard().writeText(formatLatLng(position));
      if (request !== copyRequest) {
        return;
      }
      show({ copy: result.ok ? "copied" : "failed" });
      inputs.announce()(announceCopied(result.ok), {
        priority: result.ok ? "polite" : "assertive",
      });
    },
    addressShown(address, focused) {
      if (focused) {
        return;
      }
      if (address.status === "found") {
        inputs.announce()(announceAddressFound(address.text), {
          priority: "polite",
        });
      } else if (address.status === "none") {
        inputs.announce()(announceAddressNotFound(), { priority: "polite" });
      }
    },
    reset() {
      drop();
      const next = idle();
      const unchanged =
        samePlace(snapshot.position, next.position) &&
        snapshot.address.status === "idle" &&
        snapshot.copy === "idle";
      if (!unchanged) {
        publish(next);
      }
    },
    dispose: drop,
  };
}
