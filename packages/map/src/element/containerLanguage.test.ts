// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import {
  FakeMessageCatalogue,
  type MessageCatalogue,
  type MessageStore,
  type MessageStoreState,
} from "@mapcairn/core";
import { describe, expect, it } from "vitest";
import { keepContainerLanguage } from "./containerLanguage";

/** A catalogue that says which language it speaks. */
function speaking(language: string): MessageCatalogue {
  return new FakeMessageCatalogue({ language });
}

/** A message store the test moves to another language. */
function storeIn(language: string) {
  let state: MessageStoreState = {
    messages: speaking(language),
    failed: null,
    retrying: false,
  };
  const listeners = new Set<() => void>();
  const store: MessageStore = {
    getState: () => state,
    getInitialState: () => state,
    subscribe: (listener) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    retry: () => {},
  };
  return {
    store,
    listeners,
    switchTo: (next: string) => {
      state = { ...state, messages: speaking(next) };
      for (const listener of [...listeners]) {
        listener();
      }
    },
  };
}

const HOST_LANGUAGES = {
  defaultLanguage: "en-GB",
  languages: [
    { tag: "en-GB", label: "English" },
    { tag: "af", label: "Afrikaans" },
    { tag: "ar", label: "Arabic", direction: "rtl" as const },
    { tag: "xx", label: "Odd", direction: "rtl" as const },
  ],
  load: () => new FakeMessageCatalogue(),
};

function start(language: string, { hostLanguages = true } = {}) {
  const element = document.createElement("div");
  const { store, switchTo } = storeIn(language);
  const stop = keepContainerLanguage({
    element,
    services: {
      messages: speaking("en-GB"),
      languages: hostLanguages ? HOST_LANGUAGES : undefined,
    },
    messageStore: store,
    writeDirection: true,
  });
  return { element, stop, switchTo };
}

describe("keepContainerLanguage", () => {
  it("sets lang and dir from the start, with the direction the host gave the language", () => {
    const { element } = start("ar");

    expect(element.getAttribute("lang")).toBe("ar");
    expect(element.getAttribute("dir")).toBe("rtl");
  });

  it("follows each switch, taking the direction from the host before the tag", () => {
    const { element, switchTo } = start("af");
    expect(element.getAttribute("dir")).toBe("ltr");

    switchTo("xx");
    expect(element.getAttribute("lang")).toBe("xx");
    expect(element.getAttribute("dir")).toBe("rtl");

    switchTo("en-GB");
    expect(element.getAttribute("dir")).toBe("ltr");
  });

  it("speaks English, left to right, when the host offers no languages", () => {
    const { element } = start("af", { hostLanguages: false });

    expect(element.getAttribute("lang")).toBe("en-GB");
    expect(element.getAttribute("dir")).toBe("ltr");
  });

  it("leaves a dir the page set alone", () => {
    const element = document.createElement("div");
    element.setAttribute("dir", "rtl");
    const { store, switchTo } = storeIn("af");
    const stop = keepContainerLanguage({
      element,
      services: { messages: speaking("en-GB"), languages: HOST_LANGUAGES },
      messageStore: store,
      writeDirection: false,
    });

    switchTo("en-GB");
    stop();

    expect(element.getAttribute("dir")).toBe("rtl");
  });

  it("puts lang back as the page had it, removes dir and stops listening, when stopped", () => {
    const element = document.createElement("div");
    element.setAttribute("lang", "fr");
    const { store, switchTo, listeners } = storeIn("af");
    const stop = keepContainerLanguage({
      element,
      services: { messages: speaking("en-GB"), languages: HOST_LANGUAGES },
      messageStore: store,
      writeDirection: true,
    });

    stop();
    switchTo("ar");

    expect(element.getAttribute("lang")).toBe("fr");
    expect(element.hasAttribute("dir")).toBe(false);
    expect(listeners.size).toBe(0);
  });

  it("removes lang when the page had none", () => {
    const { element, stop } = start("af");

    stop();

    expect(element.hasAttribute("lang")).toBe(false);
  });
});
