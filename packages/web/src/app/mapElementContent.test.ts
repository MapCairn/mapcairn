// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { EN_GB_CATALOGUE, type MessageKey } from "@mapcairn/core";
import { describe, expect, it } from "vitest";
import { AF_CATALOGUE } from "../i18n/af";
import {
  MAP_ABOUT,
  MAP_CREDITS_LINK,
  MAP_ENGINE_NOTICE,
  MAP_NOTES,
  MAP_TOUR,
} from "./mapElementContent";

/** Every text the host gives the map element, each of which is a message key. */
function givenTexts(): string[] {
  const { welcome, ending, steps } = MAP_TOUR;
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
    welcome.heading,
    welcome.text,
    welcome.announcement,
    ending.heading,
    ending.text,
    ...steps.flatMap((step) => [step.heading, step.text]),
  ];
}

describe("the texts the host gives the map element", () => {
  it("are all message keys, so the map shows each in the language in use without being drawn again", () => {
    const texts = givenTexts();
    expect(texts.length).toBeGreaterThan(20);
    for (const text of texts) {
      expect(Object.hasOwn(EN_GB_CATALOGUE, text), text).toBe(true);
    }
  });

  it("each have an Afrikaans text of their own", () => {
    for (const text of givenTexts()) {
      expect(AF_CATALOGUE[text as MessageKey], text).not.toBe(
        EN_GB_CATALOGUE[text as MessageKey],
      );
    }
  });
});

describe("the tour the host gives the map element", () => {
  it("has steps with ids of their own", () => {
    const ids = MAP_TOUR.steps.map((step) => step.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("is at the version the browser tests mark as answered, which is the version that was saved by earlier visits", () => {
    const fixtures = readFileSync(
      resolve(__dirname, "../../e2e/fixtures.ts"),
      "utf8",
    );
    const copy = /export const TOUR_VERSION = (\d+);/.exec(fixtures);
    expect(Number(copy?.[1])).toBe(MAP_TOUR.version);
    expect(MAP_TOUR.version).toBe(1);
  });
});
