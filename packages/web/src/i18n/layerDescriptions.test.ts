// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import {
  createMessageCatalogue,
  EN_GB_CATALOGUE,
  type MessageCatalogue,
  resolveText,
} from "@mapcairn/core";
import { describe, expect, it } from "vitest";
import { LAYER_DEFINITIONS } from "../layers";
import { AF_CATALOGUE } from "../testing/afCatalogue";
import { AF_DEFINITION_TEXTS } from "./afDefinitionTexts";

/**
 * A ceiling just above the longest description, a rainfall one that carries a
 * colour key, so that two sentences cannot grow back into a paragraph.
 */
const MAX_DESCRIPTION_LENGTH = 380;
const MAX_SENTENCES = 2;
const SENTENCE_END = /[.!?](?:\s|$)/g;

const CATALOGUES: ReadonlyArray<{
  readonly language: string;
  readonly strings: Readonly<Record<string, string>>;
  readonly catalogue: MessageCatalogue;
  /** What each rainfall description must keep, as its only colour key. */
  readonly rainfallKey: readonly RegExp[];
}> = [
  {
    language: "English",
    strings: EN_GB_CATALOGUE,
    catalogue: createMessageCatalogue(
      "en-GB",
      EN_GB_CATALOGUE,
      EN_GB_CATALOGUE,
    ),
    rainfallKey: [
      /green \(light\)/,
      /yellow and orange about 1 to 4/,
      /red about 5 to 20/,
      /dark red \(heavy\) over 20/,
      /up to 53/,
      /pale cyan, blue and purple/,
      /below 0\.1/,
    ],
  },
  {
    language: "Afrikaans",
    strings: AF_CATALOGUE,
    catalogue: createMessageCatalogue("af", AF_CATALOGUE, EN_GB_CATALOGUE, {
      definitionTexts: AF_DEFINITION_TEXTS,
    }),
    rainfallKey: [
      /groen \(lig\)/,
      /geel en oranje sowat 1 tot 4/,
      /rooi sowat 5 tot 20/,
      /donkerrooi \(swaar\) oor 20/,
      /tot by 53/,
      /ligte siaan, blou en pers/,
      /onder 0,1/,
    ],
  },
];

function descriptionsIn(catalogue: MessageCatalogue) {
  return LAYER_DEFINITIONS.map((definition) => ({
    id: definition.id,
    text: resolveText(catalogue, definition.description),
  }));
}

describe.each(CATALOGUES)(
  "the layer descriptions in $language",
  ({ catalogue, rainfallKey }) => {
    it.each(descriptionsIn(catalogue))(
      "say what $id shows in one or two short sentences",
      ({ text }) => {
        expect(text.match(SENTENCE_END)?.length).toBeLessThanOrEqual(
          MAX_SENTENCES,
        );
        expect(text.length).toBeLessThanOrEqual(MAX_DESCRIPTION_LENGTH);
      },
    );

    it.each(
      descriptionsIn(catalogue).filter(({ id }) => id.startsWith("rainfall")),
    )("keep the whole colour key of $id", ({ text }) => {
      for (const part of rainfallKey) {
        expect(text).toMatch(part);
      }
    });
  },
);

/** A basemap named in running text, as "the Streets basemap" is. */
const NAMED_BASEMAPS = [
  /the (\p{Lu}\p{L}*) basemap/gu,
  /die (\p{Lu}\p{L}*)-basiskaart/gu,
];

describe.each(CATALOGUES)(
  "the basemaps the $language text names",
  ({ strings, catalogue }) => {
    it("are all offered", () => {
      const keys = Object.keys(EN_GB_CATALOGUE) as Array<
        keyof typeof EN_GB_CATALOGUE
      >;
      const offered = keys
        .filter((key) => /^basemap\.\w+\.name$/.test(key))
        .map((key) => resolveText(catalogue, key));
      const named = Object.values(strings).flatMap((value) =>
        NAMED_BASEMAPS.flatMap((pattern) =>
          [...value.matchAll(pattern)].map((match) => match[1]),
        ),
      );
      expect(named.length).toBeGreaterThan(0);
      expect(named.filter((name) => !offered.includes(name ?? ""))).toEqual([]);
    });
  },
);
