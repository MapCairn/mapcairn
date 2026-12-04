// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import {
  languageDirection,
  type MessageStore,
  type Services,
} from "@mapcairn/core";
import { activeMessages } from "../services/activeMessageSource";

/** What {@link keepContainerLanguage} needs from the mount. */
export interface ContainerLanguageOptions {
  /** The element that holds the map. */
  readonly element: HTMLElement;
  /** The services the map runs on: its messages and the languages the host offers. */
  readonly services: Pick<Services, "messages" | "languages">;
  /** The message store the language is read from, the one the interface speaks. */
  readonly messageStore: MessageStore;
  /** Whether the map may write `dir`. False when the page set its own on the element. */
  readonly writeDirection: boolean;
}

/**
 * Keeps `lang` and `dir` on the map's element in step with the language the
 * interface speaks, from the start and after each switch, so a screen reader
 * uses the right voice and a right-to-left language lays out as one. Returns
 * the function that stops: it puts `lang` back as the page had it, and removes
 * `dir`.
 */
export function keepContainerLanguage({
  element,
  services,
  messageStore,
  writeDirection,
}: ContainerLanguageOptions): () => void {
  const before = element.getAttribute("lang");

  function write(): void {
    const { language } = activeMessages(services, messageStore.getState());
    element.setAttribute("lang", language);
    if (!writeDirection) {
      return;
    }
    const offered = services.languages?.languages.find(
      (option) => option.tag === language,
    );
    element.setAttribute(
      "dir",
      offered?.direction ?? languageDirection(language),
    );
  }

  write();
  const unsubscribe = messageStore.subscribe(write);

  return () => {
    unsubscribe();
    if (before === null) {
      element.removeAttribute("lang");
    } else {
      element.setAttribute("lang", before);
    }
    if (writeDirection) {
      element.removeAttribute("dir");
    }
  };
}
