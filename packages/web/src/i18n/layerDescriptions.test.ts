// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import {
  createMessageCatalogue,
  EN_GB_CATALOGUE,
  legendFor,
  type MessageCatalogue,
  resolveText,
} from "@mapcairn/core";
import { describe, expect, it } from "vitest";
import { LAYER_DEFINITIONS } from "../layers";
import { AF_CATALOGUE } from "../testing/afCatalogue";
import { AF_DEFINITION_TEXTS } from "./afDefinitionTexts";

/**
 * A ceiling just above the longest description, so that two sentences cannot
 * grow back into a paragraph. A colour scale belongs in the layer's key.
 */
const MAX_DESCRIPTION_LENGTH = 200;
const MAX_SENTENCES = 2;
const SENTENCE_END = /[.!?](?:\s|$)/g;

const CATALOGUES: ReadonlyArray<{
  readonly language: string;
  readonly strings: Readonly<Record<string, string>>;
  readonly catalogue: MessageCatalogue;
  /** What each rainfall key must say, as the layers' only colour scale. */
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
      /up to about 1 mm per hour: green/,
      /1 to 4: yellow and orange/,
      /5 to 20: red/,
      /over 20, up to 53: dark red/,
      /pale cyan, blue and purple/,
      /Below 0\.1: not drawn/,
    ],
  },
  {
    language: "Afrikaans",
    strings: AF_CATALOGUE,
    catalogue: createMessageCatalogue("af", AF_CATALOGUE, EN_GB_CATALOGUE, {
      definitionTexts: AF_DEFINITION_TEXTS,
    }),
    rainfallKey: [
      /tot sowat 1 mm per uur: groen/,
      /1 tot 4: geel en oranje/,
      /5 tot 20: rooi/,
      /oor 20, tot by 53: donkerrooi/,
      /ligte siaan, blou en pers/,
      /Onder 0,1: nie geteken nie/,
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
      LAYER_DEFINITIONS.filter(({ id }) => id.startsWith("rainfall")).map(
        (definition) => ({
          id: definition.id,
          rows: legendFor(definition, catalogue).entries,
        }),
      ),
    )("keep the whole colour scale of $id in its key, as words", ({ rows }) => {
      const scale = rows.map((row) => row.label).join(" ");
      for (const part of rainfallKey) {
        expect(scale).toMatch(part);
      }
      expect(rows.every((row) => row.swatch === "none")).toBe(true);
    });

    it.each(
      descriptionsIn(catalogue).filter(({ id }) => id.startsWith("rainfall")),
    )("leave the colour scale out of the description of $id", ({ text }) => {
      expect(text).not.toMatch(/\bgreen|\bgroen/);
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
