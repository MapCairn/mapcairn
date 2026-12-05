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
import { AF_CATALOGUE } from "./af";
import { AF_DEFINITION_TEXTS } from "./afDefinitionTexts";

/** The longest description the Layers panel is asked to show. */
const MAX_DESCRIPTION_LENGTH = 380;
const MAX_SENTENCES = 2;
const SENTENCE_END = /[.!?](?:\s|$)/g;

const CATALOGUES: ReadonlyArray<{
  readonly language: string;
  readonly catalogue: MessageCatalogue;
}> = [
  {
    language: "English",
    catalogue: createMessageCatalogue(
      "en-GB",
      EN_GB_CATALOGUE,
      EN_GB_CATALOGUE,
    ),
  },
  {
    language: "Afrikaans",
    catalogue: createMessageCatalogue("af", AF_CATALOGUE, EN_GB_CATALOGUE, {
      definitionTexts: AF_DEFINITION_TEXTS,
    }),
  },
];

/** A word each rainfall description must keep, as its only colour key. */
const RAINFALL_KEY: Readonly<Record<string, readonly RegExp[]>> = {
  English: [
    /green \(light\)/,
    /yellow and orange about 1 to 4/,
    /red about 5 to 20/,
    /dark red \(heavy\) over 20/,
    /up to 53/,
    /pale cyan, blue and purple/,
    /below 0\.1/,
  ],
  Afrikaans: [
    /groen \(lig\)/,
    /geel en oranje sowat 1 tot 4/,
    /rooi sowat 5 tot 20/,
    /donkerrooi \(swaar\) oor 20/,
    /tot by 53/,
    /ligte siaan, blou en pers/,
    /onder 0,1/,
  ],
};

function descriptionsIn(catalogue: MessageCatalogue) {
  return LAYER_DEFINITIONS.map((definition) => ({
    id: definition.id,
    text: resolveText(catalogue, definition.description),
  }));
}

describe.each(CATALOGUES)(
  "the layer descriptions in $language",
  ({ language, catalogue }) => {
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
      for (const part of RAINFALL_KEY[language] ?? []) {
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
  ({ catalogue }) => {
    it("are all offered", () => {
      const keys = Object.keys(EN_GB_CATALOGUE) as Array<
        keyof typeof EN_GB_CATALOGUE
      >;
      const offered = keys
        .filter((key) => /^basemap\.\w+\.name$/.test(key))
        .map((key) => resolveText(catalogue, key));
      const source =
        catalogue.language === "af" ? AF_CATALOGUE : EN_GB_CATALOGUE;
      const named = Object.values(source).flatMap((value) =>
        NAMED_BASEMAPS.flatMap((pattern) =>
          [...value.matchAll(pattern)].map((match) => match[1]),
        ),
      );
      expect(named.length).toBeGreaterThan(0);
      expect(named.filter((name) => !offered.includes(name ?? ""))).toEqual([]);
    });
  },
);
