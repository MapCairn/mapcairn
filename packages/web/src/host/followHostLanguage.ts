// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import type { MessageKey, MessageStore, Services } from "@mapcairn/core";
import { composeTitle, type PageTitleHandle } from "../i18n/pageTitle";
import { documentLanguageFor } from "./documentLanguage";
import { MESSAGE_ATTRIBUTE } from "./pageMarkup";

/** What {@link followHostLanguage} reads and writes. */
export interface FollowLanguageDeps {
  readonly document: Document;
  /** The host's one message store, which the map element reads too. */
  readonly store: MessageStore;
  /** The services whose changes can change the language the page wants. */
  readonly services: Pick<Services, "languages" | "settings" | "preferences">;
  /** The page's name in the tab title, or nothing for a page whose title stays as the server wrote it. */
  readonly title?: PageTitleHandle;
}

/**
 * Keeps a page of the reference host in the language the visitor's setting and
 * browser resolve to, while the page is open: `<html lang dir>`, the tab title
 * and every element marked with a catalogue message (`MESSAGE_ATTRIBUTE`).
 * It runs once at once and again when the message store, the stored choice or
 * the browser's languages change, so the language the map's Settings switches
 * reaches the page's own words as well.
 *
 * @returns The function that stops following.
 */
export function followHostLanguage({
  document: doc,
  store,
  services,
  title,
}: FollowLanguageDeps): () => void {
  const apply = (): void => {
    const { messages, failed } = store.getState();
    const update = documentLanguageFor({
      language: messages.language,
      languages: services.languages,
      choice: services.settings.get().language,
      browserLanguages: services.preferences.get().languages,
      failed,
      current: doc.documentElement.lang,
    });
    if (update !== undefined) {
      doc.documentElement.lang = update.lang;
      doc.documentElement.dir = update.dir;
    }
    if (title !== undefined) {
      doc.title = composeTitle(messages.t(title.titleKey, {}), title.brand);
    }
    for (const element of doc.querySelectorAll(`[${MESSAGE_ATTRIBUTE}]`)) {
      const key = element.getAttribute(MESSAGE_ATTRIBUTE);
      const text = messages.t(key as MessageKey, {});
      if (element.textContent !== text) {
        element.textContent = text;
      }
    }
  };
  const stops = [
    store.subscribe(apply),
    services.settings.subscribe(apply),
    services.preferences.subscribe(apply),
  ];
  apply();
  return () => {
    for (const stop of stops) {
      stop();
    }
  };
}
