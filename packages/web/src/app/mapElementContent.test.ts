// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { EN_GB_CATALOGUE, type MessageKey } from "@mapcairn/core";
import { describe, expect, it } from "vitest";
import { PSEUDO_CATALOGUE } from "../testing/pseudoLocale";
import {
  MAP_ABOUT,
  MAP_CREDITS_LINK,
  MAP_ENGINE_NOTICE,
  MAP_NOTES,
  MAP_TOOLS,
} from "./mapElementContent";

/** Every text the host gives the map element, each of which is a message key. */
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
  it("are all message keys, so the map shows each in the language in use without being drawn again", () => {
    const texts = givenTexts();
    // Three notes, four About texts, the credits link and three engine notices.
    expect(texts).toHaveLength(11);
    for (const text of texts) {
      expect(Object.hasOwn(EN_GB_CATALOGUE, text), text).toBe(true);
    }
  });

  it("each have a text of their own in another language", () => {
    for (const text of givenTexts()) {
      expect(PSEUDO_CATALOGUE[text as MessageKey], text).not.toBe(
        EN_GB_CATALOGUE[text as MessageKey],
      );
    }
  });
});

describe("the tools the host gives the map element", () => {
  it("are named as the map now names them, so the host's own map gives no warning", () => {
    expect(MAP_TOOLS.split(" ")).toEqual([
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
