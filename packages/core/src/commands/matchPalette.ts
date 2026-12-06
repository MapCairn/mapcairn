// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors

/**
 * One command as the matcher sees it: every text already resolved in the
 * language in use, so the matcher knows no message keys.
 *
 * @internal
 */
export interface PaletteCandidate {
  /** The command's id, returned in the result. */
  readonly id: string;
  /** The title the row shows. */
  readonly title: string;
  /** The title of the command's group. It is matched too. */
  readonly group: string;
  /** Extra words that find the command. */
  readonly keywords: readonly string[];
}

/**
 * How well a candidate matched, as the dialog needs it: `exact` and
 * `titleStart` are "title-start or better"; `title` matched every word in the
 * title; `other` needed a keyword or the group's title.
 *
 * @internal
 */
export type PaletteMatchTier = "exact" | "titleStart" | "title" | "other";

/**
 * A candidate that matched, in display order.
 *
 * @internal
 */
export interface PaletteMatch {
  /** The id of the matching candidate. */
  readonly id: string;
  /** How well it matched. */
  readonly tier: PaletteMatchTier;
}

/** A word that matched a title word: the best field. */
const FIELD_TITLE = 0;

/** A word that matched a keyword. */
const FIELD_KEYWORD = 1;

/** A word that matched only the group's title: the weakest field. */
const FIELD_GROUP = 2;

/** Anything that is not a letter, a mark or a number separates words. */
const SEPARATOR = /[^\p{L}\p{M}\p{N}]+/u;

/** Combining marks directly after a Latin or Greek letter. */
const MARKS_AFTER_LATIN_OR_GREEK =
  /([\p{Script=Latin}\p{Script=Greek}])\p{M}+/gu;

/** Scripts written without spaces, where a word may match anywhere. */
const UNSPACED_SCRIPT =
  /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}\p{Script=Thai}]/u;

/**
 * Folds text for comparing: lower case, `ß` as `ss`, final sigma as sigma,
 * dotted and dotless I as `i`, and combining marks removed after Latin and
 * Greek letters only, so marks of other scripts keep their meaning.
 */
function fold(text: string): string {
  return text
    .replaceAll("ı", "i")
    .toLowerCase()
    .replaceAll("ß", "ss")
    .replaceAll("ς", "σ")
    .normalize("NFD")
    .replace(MARKS_AFTER_LATIN_OR_GREEK, "$1")
    .normalize("NFC");
}

function words(text: string): string[] {
  return text.split(SEPARATOR).filter((word) => word !== "");
}

interface Prepared {
  readonly id: string;
  readonly index: number;
  readonly group: string;
  readonly titleWords: readonly string[];
  readonly titleFolded: string;
  readonly keywords: readonly { words: readonly string[]; folded: string }[];
  readonly groupWords: readonly string[];
}

function prepare(candidate: PaletteCandidate, index: number): Prepared {
  const titleFolded = fold(candidate.title);
  return {
    id: candidate.id,
    index,
    group: candidate.group,
    titleWords: words(titleFolded),
    titleFolded,
    keywords: candidate.keywords.map((keyword) => {
      const folded = fold(keyword);
      return { words: words(folded), folded };
    }),
    groupWords: words(fold(candidate.group)),
  };
}

function startsAWord(textWords: readonly string[], word: string): boolean {
  return textWords.some((textWord) => textWord.startsWith(word));
}

/**
 * The best field a query word matches, or undefined. A single word with a
 * character from a script without spaces may match anywhere in a title or
 * keyword; every other word must start a word.
 */
function fieldOf(
  word: string,
  anywhere: boolean,
  entry: Prepared,
): number | undefined {
  if (
    anywhere
      ? entry.titleFolded.includes(word)
      : startsAWord(entry.titleWords, word)
  ) {
    return FIELD_TITLE;
  }
  const inKeyword = entry.keywords.some((keyword) =>
    anywhere ? keyword.folded.includes(word) : startsAWord(keyword.words, word),
  );
  if (inKeyword) {
    return FIELD_KEYWORD;
  }
  return startsAWord(entry.groupWords, word) ? FIELD_GROUP : undefined;
}

interface Scored {
  readonly entry: Prepared;
  readonly exact: boolean;
  readonly prefix: boolean;
  readonly total: number;
}

function score(
  queryWords: readonly string[],
  anywhere: boolean,
  entry: Prepared,
): Scored | undefined {
  let total = 0;
  for (const word of queryWords) {
    const field = fieldOf(word, anywhere, entry);
    if (field === undefined) {
      return undefined;
    }
    total += field;
  }
  const prefix = queryWords.every((word, position) =>
    entry.titleWords[position]?.startsWith(word),
  );
  const exact =
    prefix &&
    queryWords.length === entry.titleWords.length &&
    queryWords.every((word, position) => entry.titleWords[position] === word);
  return { entry, exact, prefix, total };
}

function compare(a: Scored, b: Scored): number {
  return (
    Number(b.exact) - Number(a.exact) ||
    Number(b.prefix) - Number(a.prefix) ||
    a.total - b.total ||
    a.entry.titleFolded.length - b.entry.titleFolded.length ||
    a.entry.index - b.entry.index
  );
}

function byIndex(a: Scored, b: Scored): number {
  return a.entry.index - b.entry.index;
}

function tierOf(scored: Scored): PaletteMatchTier {
  if (scored.exact) {
    return "exact";
  }
  if (scored.prefix) {
    return "titleStart";
  }
  return scored.total === 0 ? "title" : "other";
}

/**
 * Filters and ranks palette candidates for a query, on the device and without
 * a request.
 *
 * The query splits on anything that is not a letter, mark or number, and every
 * word must match. A word matches the start of a word in the title, a keyword
 * or the group's title; a single word that holds a Han, Kana, Hangul or Thai
 * character may match anywhere in a title or keyword. Text is folded first (see
 * the folds in `fold`). Within a group the order is an exact title, a title
 * that starts with the query, the lowest total of word fields (title, then
 * keyword, then group), a shorter title, then input order. Groups keep the
 * order they first appear in, so ranking never moves a group. An empty query
 * returns every candidate in order, each at `titleStart`.
 *
 * @internal
 */
export function matchPalette(
  query: string,
  candidates: readonly PaletteCandidate[],
): readonly PaletteMatch[] {
  const queryWords = words(fold(query));
  const groupOrder = [...new Set(candidates.map((entry) => entry.group))];
  const anywhere =
    queryWords.length === 1 && UNSPACED_SCRIPT.test(queryWords[0] ?? "");
  const scored = candidates
    .map(prepare)
    .map((entry) => score(queryWords, anywhere, entry))
    .filter((entry): entry is Scored => entry !== undefined);
  return groupOrder.flatMap((group) =>
    scored
      .filter((entry) => entry.entry.group === group)
      .sort(queryWords.length === 0 ? byIndex : compare)
      .map((entry) => ({ id: entry.entry.id, tier: tierOf(entry) })),
  );
}
