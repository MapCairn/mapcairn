// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { isMessageKey } from "@mapcairn/core";
import { describe, expect, it } from "vitest";
import { HOST_MESSAGES } from "../i18n/hostMessages";
import {
  MAP_ABOUT,
  MAP_CREDITS_LINK,
  MAP_ENGINE_NOTICE,
  MAP_NOTES,
  MAP_TOOLS,
} from "./mapElementContent";

/** Every text the host gives the map element. */
function givenTexts(): string[] {
  return [
    ...Object.values(MAP_NOTES),
    MAP_ABOUT.heading,
    MAP_ABOUT.text,
    MAP_ABOUT.link.label,
    MAP_ABOUT.homeLink?.label ?? "",
    MAP_CREDITS_LINK.label,
    MAP_ENGINE_NOTICE.failed,
    MAP_ENGINE_NOTICE.stopped,
    MAP_ENGINE_NOTICE.action ?? "",
  ];
}

describe("the texts the host gives the map element", () => {
  it("are the host's own English, shown as written, except the notice the SDK already words", () => {
    const texts = givenTexts();
    // Three notes, four About texts, the credits link and three engine notices.
    expect(texts).toHaveLength(11);
    const hostWords = new Set<string>(Object.values(HOST_MESSAGES));
    for (const text of texts) {
      expect(text.trim(), text).not.toBe("");
      expect(hostWords.has(text) || isMessageKey(text), text).toBe(true);
    }
  });

  it("name no key the SDK has dropped, so none reaches the map as a bare key", () => {
    const hostKeys = new Set<string>(Object.keys(HOST_MESSAGES));
    for (const text of givenTexts()) {
      expect(hostKeys.has(text), text).toBe(false);
    }
  });
});

describe("the tools the host gives the map element", () => {
  it("are named as the map now names them, so the host's own map gives no warning", () => {
    expect(MAP_TOOLS).toEqual([
      "search",
      "layers",
      "directions",
      "draw",
      "locate",
      "settings",
      "commands",
    ]);
  });
});
