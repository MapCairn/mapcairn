// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import {
  type MapAdapter,
  type MapKeyAction,
  type MapKeyHelpEntry,
  type MapKeyOptions,
  type MessageCatalogue,
  mapKeyHelp,
  resolveText,
} from "@mapcairn/core";

/**
 * The hidden keyboard instructions, as plain sentences in the catalogue's
 * language: each line is "keys: description." by default. The description is
 * used exactly as the catalogue wrote it, so no code changes its case.
 */
export function keyboardInstructions(
  messages: MessageCatalogue,
  extra: readonly MapKeyHelpEntry[],
  shortcuts: MapKeyOptions,
): string {
  return [...mapKeyHelp(shortcuts), ...extra]
    .map(({ keys, description }) =>
      messages.t("host.map.keyInstruction", {
        keys: resolveText(messages, keys),
        description: resolveText(messages, description),
      }),
    )
    .join(" ");
}

/** What a key action hands to the host. */
export interface KeyActionHandlers {
  /** The pin key. */
  readonly onDropPinKey?: () => void;
  /** The identify key. */
  readonly onIdentifyKey?: () => void;
  /** The escape key. */
  readonly onEscape?: () => void;
  /** Called when a key zooms the map, which the person did. */
  readonly onUserZoom: () => void;
}

/** Runs a key action against the adapter. */
export function runKeyAction(
  adapter: MapAdapter,
  action: MapKeyAction,
  handlers: KeyActionHandlers,
): void {
  switch (action.type) {
    case "pan":
      adapter.panBy(action.dx, action.dy);
      break;
    case "zoomIn":
      adapter.zoomIn();
      handlers.onUserZoom();
      break;
    case "zoomOut":
      adapter.zoomOut();
      handlers.onUserZoom();
      break;
    case "rotate":
      adapter.rotateBy(action.degrees);
      break;
    case "resetBearing":
      adapter.resetBearing();
      break;
    case "dropPin":
      handlers.onDropPinKey?.();
      break;
    case "identify":
      handlers.onIdentifyKey?.();
      break;
    case "escape":
      handlers.onEscape?.();
      break;
  }
}

/** Listeners for the zooms the person makes on the map itself. */
export interface UserZoomListeners {
  /** Calls every listener. A listener may unsubscribe itself as it is called. */
  readonly notify: () => void;
  /** Adds a listener. Returns the function that removes it. */
  readonly subscribe: (listener: () => void) => () => void;
}

/**
 * A set of listeners for the person's own zooms. A gesture reports many
 * steps, so it holds a plain set and draws nothing.
 */
export function createUserZoomListeners(): UserZoomListeners {
  const listeners = new Set<() => void>();
  return {
    notify: () => {
      for (const listener of [...listeners]) {
        listener();
      }
    },
    subscribe: (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}
