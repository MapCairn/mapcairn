// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { PROPERTY_PARAMETERS } from "../propertyTesting/propertyParameters";
import { matchPalette, type PaletteCandidate } from "./matchPalette";

function candidate(
  title: string,
  extra: Partial<PaletteCandidate> = {},
): PaletteCandidate {
  return { id: title, title, group: "Tools", keywords: [], ...extra };
}

function ids(query: string, candidates: readonly PaletteCandidate[]): string[] {
  return matchPalette(query, candidates).map((match) => match.id);
}

describe("matchPalette ranking", () => {
  it("ranks a title that starts with the query before one that only has the word later", () => {
    expect(ids("lay", [candidate("Base layer"), candidate("Layers")])).toEqual([
      "Layers",
      "Base layer",
    ]);
  });

  it("ranks an exact title before a longer title that starts with the query", () => {
    expect(ids("map", [candidate("Map style"), candidate("Map")])).toEqual([
      "Map",
      "Map style",
    ]);
  });

  it("ranks a title word before a keyword hit and a keyword hit before a group hit", () => {
    const candidates = [
      candidate("Alpha", { id: "group", group: "Sea" }),
      candidate("Beta", { id: "keyword", group: "Sea", keywords: ["sea"] }),
      candidate("Open sea", { id: "title", group: "Sea" }),
    ];

    expect(ids("sea", candidates)).toEqual(["title", "keyword", "group"]);
  });

  it("matches a group title, so the group's name finds all its commands", () => {
    const candidates = [
      candidate("Light", { group: "Theme" }),
      candidate("Dark", { group: "Theme" }),
      candidate("Metric", { group: "Units" }),
    ];

    expect(ids("theme", candidates)).toEqual(["Dark", "Light"]);
  });

  it("requires every word to match, in any order", () => {
    const candidates = [
      candidate("Open Layers"),
      candidate("Open Settings"),
      candidate("Layers"),
    ];

    expect(ids("lay open", candidates)).toEqual(["Open Layers"]);
    expect(ids("open zzz", candidates)).toEqual([]);
  });

  it("splits the query on punctuation and spaces", () => {
    expect(ids("open,  lay-", [candidate("Open Layers")])).toEqual([
      "Open Layers",
    ]);
  });

  it("matches a word start only, not the middle of a word", () => {
    expect(ids("ayers", [candidate("Layers")])).toEqual([]);
  });

  it("prefers a shorter title, then registration order, among equal ranks", () => {
    const candidates = [
      candidate("Zoom in to the map", { id: "long" }),
      candidate("Zoom first", { id: "first" }),
      candidate("Zoom again", { id: "second" }),
    ];

    expect(ids("zoom", candidates)).toEqual(["first", "second", "long"]);
  });

  it("keeps the groups in the order given and ranks inside each group only", () => {
    const candidates = [
      candidate("Base layer", { id: "tools-late", group: "Tools" }),
      candidate("Layers", { id: "layers-first", group: "Layers" }),
      candidate("Layers panel", { id: "tools-early", group: "Tools" }),
    ];

    expect(ids("lay", candidates)).toEqual([
      "tools-early",
      "tools-late",
      "layers-first",
    ]);
  });

  it("reports a tier that tells a title start from the rest", () => {
    const candidates = [
      candidate("Layers", { id: "exact" }),
      candidate("Layers panel", { id: "start" }),
      candidate("Base layers", { id: "word" }),
      candidate("Other", { id: "keyword", keywords: ["layers"] }),
    ];

    expect(matchPalette("layers", candidates)).toEqual([
      { id: "exact", tier: "exact" },
      { id: "start", tier: "titleStart" },
      { id: "word", tier: "title" },
      { id: "keyword", tier: "other" },
    ]);
  });

  it("returns every candidate in order for an empty query, at the title start", () => {
    const candidates = [candidate("B"), candidate("A")];

    expect(matchPalette("  ", candidates)).toEqual([
      { id: "B", tier: "titleStart" },
      { id: "A", tier: "titleStart" },
    ]);
  });

  it("returns nothing when nothing matches", () => {
    expect(ids("zzz", [candidate("Layers")])).toEqual([]);
  });
});

describe("matchPalette folding", () => {
  it.each([
    ["e", "Être"],
    ["fete", "Fête"],
    ["ete", "Été"],
    ["ë", "Ëxample"],
    ["strasse", "Straße"],
    ["ss", "Ssanyong"],
    ["istanbul", "İstanbul"],
    ["ilk", "Ilk"],
    ["ılık", "Ilık"],
    ["σ", "ςeta"],
    ["ελλας", "Ελλάς"],
  ])("finds %s in %s", (query, title) => {
    expect(ids(query, [candidate(title)])).toEqual([title]);
  });

  it("finds a letter followed by a mark whichever way the mark is written", () => {
    const composed = "é";
    const decomposed = "é";

    expect(ids(composed, [candidate(`${decomposed}cole`)])).toHaveLength(1);
    expect(ids(decomposed, [candidate(`${composed}cole`)])).toHaveLength(1);
  });

  it("keeps the marks of other scripts", () => {
    const hebrewWithPoint = "שָלוֹם";
    const hebrewBare = "שלום";
    const devanagariWithSign = "कि";
    const devanagariBare = "क";

    expect(ids(hebrewBare, [candidate(hebrewWithPoint)])).toEqual([]);
    expect(ids(hebrewWithPoint, [candidate(hebrewBare)])).toEqual([]);
    expect(ids(hebrewWithPoint, [candidate(hebrewWithPoint)])).toHaveLength(1);
    expect(ids(devanagariWithSign, [candidate(devanagariBare)])).toEqual([]);
    expect(
      ids(devanagariWithSign, [candidate(devanagariWithSign)]),
    ).toHaveLength(1);
  });

  it("lets a single Han, Kana, Hangul or Thai word match in the middle of a title", () => {
    expect(ids("京", [candidate("東京都")])).toEqual(["東京都"]);
    expect(ids("たか", [candidate("おたかな")])).toEqual(["おたかな"]);
    expect(ids("한", [candidate("대한민국")])).toEqual(["대한민국"]);
    expect(ids("ไทย", [candidate("ประเทศไทย")])).toEqual(["ประเทศไทย"]);
  });

  it("matches a keyword in the middle for such a word, but a Latin word still needs a word start", () => {
    expect(ids("京", [candidate("Tokyo", { keywords: ["東京"] })])).toEqual([
      "Tokyo",
    ]);
    expect(ids("kyo", [candidate("Tokyo")])).toEqual([]);
  });
});

describe("matchPalette properties", () => {
  const latinAndGreek = [
    ..."abcdeéèêëfghiîïjklmnoöpqrsßtuüvwxyzαβγδεζηθικλμνξοπρσςτυφχψω",
  ];
  const marks = ["\u0300", "\u0301", "\u0302", "\u0308", "\u0327"];
  const wordArbitrary = fc
    .array(
      fc.tuple(
        fc.constantFrom(...latinAndGreek),
        fc.array(fc.constantFrom(...marks), { maxLength: 2 }),
      ),
      { minLength: 1, maxLength: 6 },
    )
    .map((letters) =>
      letters.map(([letter, ms]) => `${letter}${ms.join("")}`).join(""),
    );
  const textArbitrary = fc
    .array(wordArbitrary, { minLength: 1, maxLength: 3 })
    .map((words) => words.join(" "));
  const candidatesArbitrary = fc
    .array(
      fc.record({
        title: textArbitrary,
        group: fc.constantFrom("Tools", "Layers", "Theme"),
        keywords: fc.array(textArbitrary, { maxLength: 2 }),
      }),
      { maxLength: 8 },
    )
    .map((items) => items.map((item, index) => ({ ...item, id: `c${index}` })));
  const anyQuery = fc.oneof(textArbitrary, fc.string({ maxLength: 12 }));

  it("returns each input id at most once and nothing else", async () => {
    await fc.assert(
      fc.property(anyQuery, candidatesArbitrary, (query, candidates) => {
        const result = ids(query, candidates);
        const input = new Set(candidates.map((entry) => entry.id));

        expect(new Set(result).size).toBe(result.length);
        expect(result.every((id) => input.has(id))).toBe(true);
      }),
      PROPERTY_PARAMETERS,
    );
  });

  it("returns every candidate in input order for an empty query", async () => {
    await fc.assert(
      fc.property(candidatesArbitrary, (candidates) => {
        const groupsInOrder = [...new Set(candidates.map((c) => c.group))];
        const expected = groupsInOrder.flatMap((group) =>
          candidates.filter((c) => c.group === group).map((c) => c.id),
        );

        expect(ids("", candidates)).toEqual(expected);
      }),
      PROPERTY_PARAMETERS,
    );
  });

  it("gives the same result for upper case and for a query without marks, in these scripts", async () => {
    await fc.assert(
      fc.property(textArbitrary, candidatesArbitrary, (query, candidates) => {
        const upper = query.toUpperCase();
        const unmarked = query.normalize("NFD").replace(/\p{M}/gu, "");

        expect(matchPalette(upper, candidates)).toEqual(
          matchPalette(query, candidates),
        );
        expect(matchPalette(unmarked, candidates)).toEqual(
          matchPalette(query, candidates),
        );
      }),
      PROPERTY_PARAMETERS,
    );
  });

  it("keeps equal candidates in their input order", async () => {
    await fc.assert(
      fc.property(
        textArbitrary,
        fc.integer({ min: 2, max: 6 }),
        (title, count) => {
          const candidates = Array.from({ length: count }, (_, index) =>
            candidate(title, { id: `c${index}` }),
          );

          expect(ids(title, candidates)).toEqual(candidates.map((c) => c.id));
        },
      ),
      PROPERTY_PARAMETERS,
    );
  });

  it("returns a candidate when the query is the start of its title", async () => {
    await fc.assert(
      fc.property(
        candidatesArbitrary.filter((candidates) => candidates.length > 0),
        fc.nat(),
        fc.nat(),
        (candidates, pick, cut) => {
          const target = candidates[pick % candidates.length];
          const first = (target?.title.split(" ")[0] ?? "").normalize("NFC");
          const query = first.slice(0, (cut % first.length) + 1);

          expect(ids(query, candidates)).toContain(target?.id);
        },
      ),
      PROPERTY_PARAMETERS,
    );
  });
});

describe("matchPalette tiers and scripts", () => {
  function tiers(query: string, candidates: readonly PaletteCandidate[]) {
    return matchPalette(query, candidates).map(
      (match) => `${match.id}:${match.tier}`,
    );
  }

  it("calls a prefix of a one-word title titleStart, not exact", () => {
    expect(tiers("lay", [candidate("Layers")])).toEqual(["Layers:titleStart"]);
  });

  it("calls words out of order title, not titleStart", () => {
    expect(tiers("lay open", [candidate("Open Layers")])).toEqual([
      "Open Layers:title",
    ]);
  });

  it("needs the second word to start the second title word for titleStart", () => {
    expect(tiers("open set", [candidate("Open Layers Settings")])).toEqual([
      "Open Layers Settings:title",
    ]);
  });

  it("calls a group-only match other", () => {
    expect(tiers("tools", [candidate("Zed")])).toEqual(["Zed:other"]);
  });

  it("ranks a keyword above a group hit when the group row is shorter and first", () => {
    const candidates = [
      candidate("Al", { id: "group", group: "Sea" }),
      candidate("Beta", { id: "keyword", group: "Sea", keywords: ["sea"] }),
    ];

    expect(ids("sea", candidates)).toEqual(["keyword", "group"]);
  });

  it("treats digits as word characters", () => {
    expect(ids("3", [candidate("Zoom 3"), candidate("Pan")])).toEqual([
      "Zoom 3",
    ]);
  });

  it("matches Katakana in the middle of a title", () => {
    expect(ids("トウ", [candidate("ヒトウタ")])).toEqual(["ヒトウタ"]);
  });

  it("does not match two CJK words anywhere", () => {
    expect(ids("東 京", [candidate("東京都")])).toEqual([]);
  });

  it("does not match a Hangul syllable by its first jamo pair", () => {
    expect(ids("하", [candidate("한")])).toEqual([]);
  });
});
