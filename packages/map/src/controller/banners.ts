// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import type { DevicePreferences, MapEngineErrorReason } from "@mapcairn/core";
import type {
  BannersView,
  ConnectionNoticeKind,
  EngineNoticeKind,
} from "./types";

/**
 * How long the browser's online signal must hold before the person is told it
 * changed. Browsers fire `offline` and `online` for a moment's dropout, and a
 * notice for each would be noise; a change that reverses inside this time is
 * never said.
 */
export const CONNECTION_SETTLE_MS = 1500;

/**
 * The notice each reason for a map that cannot run is said by. A reason left
 * out is said elsewhere: no WebGL and a failed load of the interface each draw
 * their own notice in the map's place, and a failed image export is not the
 * map's failure.
 */
const ENGINE_NOTICES: Partial<Record<MapEngineErrorReason, EngineNoticeKind>> =
  { "load-failed": "failed", stopped: "stopped" };

/** What the status banners are built over. */
export interface BannersOptions {
  readonly preferences: DevicePreferences;
  /** Called when a banner changes on its own, after a delay. */
  readonly changed: () => void;
}

/**
 * The status banners of one map that are the controller's to decide: the
 * connection notice (the device went offline, or is back), and whether the
 * tile error is shown. A change of connection counts once it has held for
 * {@link CONNECTION_SETTLE_MS}, so a flickering connection says each real
 * change once, and "back online" is only said after an offline notice. It
 * reads only the browser's own signal; a page that opens offline says so after
 * the delay. A dismissed tile error comes back for the next failure, not the
 * same one, and is left out while the connection notice is up, because both
 * would say that the map could not load.
 */
export function createBanners({ preferences, changed }: BannersOptions) {
  let notice: ConnectionNoticeKind | null = null;
  /** The connection state the person has been told, which starts as online. */
  let said = true;
  /** The last signal read, so a preference that is not the connection starts no delay. */
  let seen = true;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let tileFailed = false;
  let tileDismissed = false;
  let engine: EngineNoticeKind | null = null;
  let engineDismissed = false;
  let view: BannersView | undefined;

  const watch = (): void => {
    const online = preferences.get().online !== false;
    if (online === seen) {
      return;
    }
    seen = online;
    clearTimeout(timer);
    timer = undefined;
    if (online === said) {
      return;
    }
    timer = setTimeout(() => {
      timer = undefined;
      said = online;
      notice = online ? "online" : "offline";
      changed();
    }, CONNECTION_SETTLE_MS);
  };
  watch();
  const release = preferences.subscribe(watch);

  return {
    dismissConnection: (): void => {
      notice = null;
    },
    tileErrorChanged: (failed: boolean): void => {
      tileFailed = failed;
      if (!failed) {
        tileDismissed = false;
      }
    },
    dismissTileError: (): void => {
      tileDismissed = true;
    },
    engineErrorChanged: (reason: MapEngineErrorReason | null): void => {
      const next = reason === null ? null : (ENGINE_NOTICES[reason] ?? null);
      // A dismissal is for the failure it named, so another kind, or none, ends it.
      if (next !== engine) {
        engineDismissed = false;
      }
      engine = next;
    },
    dismissEngineError: (): void => {
      engineDismissed = true;
    },
    /**
     * Whether the browser says the device is offline now, before or after the
     * notice shows. A report that a basemap is down is no news then.
     */
    offline: (): boolean => preferences.get().online === false,
    view: (): BannersView => {
      const next = {
        connection: notice,
        tileError: tileFailed && !tileDismissed && notice === null,
        engine: engineDismissed ? null : engine,
      };
      if (
        view?.connection !== next.connection ||
        view.tileError !== next.tileError ||
        view.engine !== next.engine
      ) {
        view = next;
      }
      return view;
    },
    dispose: (): void => {
      clearTimeout(timer);
      timer = undefined;
      release();
    },
  };
}
