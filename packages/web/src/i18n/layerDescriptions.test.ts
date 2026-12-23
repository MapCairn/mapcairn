// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import {
  createMessageCatalog,
  EN_US_CATALOG,
  legendFor,
  type MessageCatalog,
  resolveText,
} from "@mapcairn/core";
import { describe, expect, it } from "vitest";
import { LAYER_DEFINITIONS } from "../layers";
import { HOST_MESSAGES } from "./hostMessages";

/**
 * A ceiling just above the longest description, so that two sentences cannot
 * grow back into a paragraph. A color scale belongs in the layer's key.
 */
const MAX_DESCRIPTION_LENGTH = 200;
const MAX_SENTENCES = 2;
const SENTENCE_END = /[.!?](?:\s|$)/g;

const CATALOGS: ReadonlyArray<{
  readonly language: string;
  readonly strings: Readonly<Record<string, string>>;
  readonly catalog: MessageCatalog;
  /** What each rainfall key must say, as the layers' only color scale. */
  readonly rainfallKey: readonly RegExp[];
}> = [
  {
    language: "English",
    strings: { ...EN_US_CATALOG, ...HOST_MESSAGES },
    catalog: createMessageCatalog("en-US", EN_US_CATALOG),
    rainfallKey: [
      /up to about 1 mm per hour: green/,
      /1 to 4: yellow and orange/,
      /5 to 20: red/,
      /over 20, up to 53: dark red/,
      /pale cyan, blue and purple/,
      /Below 0\.1: not drawn/,
    ],
  },
];

function descriptionsIn(catalog: MessageCatalog) {
  return LAYER_DEFINITIONS.map((definition) => ({
    id: definition.id,
    text: resolveText(catalog, definition.description),
  }));
}

describe.each(CATALOGS)(
  "the layer descriptions in $language",
  ({ catalog, rainfallKey }) => {
    it.each(descriptionsIn(catalog))(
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
          rows: legendFor(definition, catalog).entries,
        }),
      ),
    )("keep the whole color scale of $id in its key, as words", ({ rows }) => {
      const scale = rows.map((row) => row.label).join(" ");
      for (const part of rainfallKey) {
        expect(scale).toMatch(part);
      }
      expect(rows.every((row) => row.swatch === "none")).toBe(true);
    });

    it.each(
      descriptionsIn(catalog).filter(({ id }) => id.startsWith("rainfall")),
    )("leave the color scale out of the description of $id", ({ text }) => {
      expect(text).not.toMatch(/\bgreen/);
    });
  },
);

/** A basemap named in running text, as "the Streets basemap" is. */
const NAMED_BASEMAPS = [/the (\p{Lu}\p{L}*) basemap/gu];

describe.each(CATALOGS)(
  "the basemaps the $language text names",
  ({ strings, catalog }) => {
    it("are all offered", () => {
      const keys = Object.keys(EN_US_CATALOG) as Array<
        keyof typeof EN_US_CATALOG
      >;
      const offered = keys
        .filter((key) => /^basemap\.\w+\.name$/.test(key))
        .map((key) => resolveText(catalog, key));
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
