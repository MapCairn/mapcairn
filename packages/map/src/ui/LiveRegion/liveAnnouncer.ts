// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { formatMessage, type MessageCatalogue } from "@mapcairn/core";
import { createSessionStore } from "../../session/sessionPlumbing";
import {
  type Announce,
  type AnnouncePriority,
  type AnnounceText,
  createAnnouncer,
} from "./announcer";

/** What the two live regions say now, by priority. */
export type LiveTexts = Readonly<Record<AnnouncePriority, string>>;

/**
 * An announcer and the text its two regions hold, with nothing drawn, so
 * whoever owns the map can keep it and whatever draws the regions can read it.
 */
export interface LiveAnnouncer {
  /** Says a message in the region of its priority, as {@link createAnnouncer} does. */
  readonly announce: AnnounceText;
  /**
   * Holds the polite region back while the page is inert, as behind a modal
   * dialog, where a region is not spoken. A polite message waits and is spoken
   * once, by the usual rules, when the returned function releases the hold. An
   * assertive message is not held: it goes to `urgent`, which says it
   * somewhere that can be heard, and the app's own region does not repeat it.
   */
  readonly hold: (urgent: (message: string) => void) => () => void;
  /** What the regions say now; the same object until a region changes. */
  readonly getTexts: () => LiveTexts;
  /** Calls `listener` after each change to a region. Returns how to stop. */
  readonly subscribe: (listener: () => void) => () => void;
  /** Drops what is still waiting to be said. */
  readonly dispose: () => void;
}

/** Makes a {@link LiveAnnouncer} with both regions empty. */
export function createLiveAnnouncer(): LiveAnnouncer {
  const store = createSessionStore<LiveTexts>({ polite: "", assertive: "" });
  const announcer = createAnnouncer({
    setText: (priority, text) =>
      store.show({ ...store.getSnapshot(), [priority]: text }),
  });
  let urgent: ((message: string) => void) | undefined;
  const announce: AnnounceText = (message, options) => {
    if (urgent !== undefined && options?.priority === "assertive") {
      urgent(message);
      return;
    }
    announcer.announce(message, options);
  };
  const hold = (sink: (message: string) => void) => {
    urgent = sink;
    const release = announcer.hold("polite");
    return () => {
      if (urgent === sink) {
        urgent = undefined;
      }
      release();
    };
  };
  return {
    announce,
    hold,
    getTexts: store.getSnapshot,
    subscribe: store.subscribe,
    dispose: announcer.dispose,
  };
}

/**
 * Makes the {@link Announce} a part calls: it words a message with the
 * catalogue current at that moment, puts what `format` returns for it, if
 * anything, ahead of the text, and says the result through `say`.
 *
 * @param say - Where the finished text goes.
 * @param catalogue - The catalogue to word a message with, read each time.
 * @param format - Returns how to start each text, or undefined to leave it as
 *   it is, read each time.
 */
export function announceThrough(
  say: AnnounceText,
  catalogue: () => MessageCatalogue,
  format: () => ((text: string) => string) | undefined,
): Announce {
  return (message, options) => {
    const text =
      typeof message === "string"
        ? message
        : formatMessage(catalogue(), message);
    say(format()?.(text) ?? text, options);
  };
}
