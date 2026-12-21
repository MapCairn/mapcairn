// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors

/**
 * The most bytes of Markdown one part of a repository document may hold,
 * counting the table header a continuation part repeats. A part is never cut
 * inside a code block or a table row, so one made of a single such block may
 * be larger. About ten thousand tokens: a page a phone reads without a long
 * scroll and a model reads whole.
 */
export const PART_CEILING = 40_000;

const FENCE = /^\s*(?:```|~~~)/;
const LONG_FENCE = /^\s*(?:`{4,}|~{4,})/;
const TITLE = /^# (.+?)\s*$/;
const SECTION = /^## (.+?)\s*$/;
const HEADING = /^(#{1,6}) /;
const HEADING_TEXT = /^(#{2,6}) (.+?)\s*$/;
const TABLE_LINE = /^\s*\|/;
const MARKDOWN_LINK = /\[([^\]]+)\]\([^)]*\)/g;
const MARKDOWN_MARKS = /[`*]/g;
const NOT_IN_AN_ID = /[^\p{L}\p{M}\p{N}\p{Pc} -]/gu;

const SUBHEADING = /^#{3,6} (.+?)\s*$/;
const TABLE_ROW = /^\|\s*(.+?)\s*\|/;
const TABLE_SEPARATOR = /^\|[\s:|-]+$/;
const LEAD_IN = /^(?:(?:[-*]|\d+\.) )?\*\*(.+?)\*\*/;
const TRAILING_STOP = /[.:]$/;

/** The longest title that also names its section, which a sidebar and a search result show whole. */
export const TITLE_MAX_LENGTH = 60;

const textEncoder = new TextEncoder();

/** The size of a text in bytes, as a file or a download counts it. */
function byteLength(text: string): number {
  return textEncoder.encode(text).length;
}

/** A heading's text as a reader sees it: links, code and emphasis marks removed. */
export function plainHeading(markdown: string): string {
  return markdown
    .replace(MARKDOWN_LINK, "$1")
    .replace(MARKDOWN_MARKS, "")
    .trim();
}

/**
 * The id the framework gives a heading: its plain text in lower case, with
 * everything but letters, numbers, `_`, `-` and spaces removed and each space
 * made a hyphen.
 * @param text - The heading's text as written in Markdown.
 */
export function slugifyHeading(text: string): string {
  return plainHeading(text)
    .toLowerCase()
    .replace(NOT_IN_AN_ID, "")
    .replaceAll(" ", "-");
}

/** One heading of a part: its level, plain text and id. */
export interface PartHeading {
  readonly level: number;
  readonly text: string;
  readonly id: string;
}

/**
 * The headings of a text from level two down, not counting a heading inside a
 * code block.
 * @param markdown - Part of a document's Markdown.
 */
export function headingsOf(markdown: string): PartHeading[] {
  const headings: PartHeading[] = [];
  let inFence = false;
  for (const line of markdown.split("\n")) {
    if (FENCE.test(line)) {
      inFence = !inFence;
      continue;
    }
    const match = inFence ? null : HEADING_TEXT.exec(line);
    if (match) {
      headings.push({
        level: (match[1] ?? "").length,
        text: plainHeading(match[2] ?? ""),
        id: slugifyHeading(match[2] ?? ""),
      });
    }
  }
  return headings;
}

/** One part of a repository document: a section, or a run of a section that was too long. */
export interface DocPart {
  /** The part's file name without its extension, unique in its document. */
  readonly stem: string;
  /** The title the part's page shows, with its place when its section was split. */
  readonly title: string;
  /** The title of the section the part belongs to. */
  readonly sectionTitle: string;
  /** This part's place among the section's parts, from 1. */
  readonly part: number;
  /** How many parts the section has. */
  readonly parts: number;
  /**
   * What the part covers, in order: its subsection headings, the first cell of
   * each table row and the bold lead-in of each paragraph or list item. Empty
   * for a part that is only prose.
   */
  readonly topics: readonly string[];
  /** The source text of the part, verbatim, from its own heading line when it has one. */
  readonly markdown: string;
  /** The header a part that starts inside a table repeats, or an empty string. */
  readonly tableHeader: string;
  /** The size in bytes of the table header and the text. */
  readonly bytes: number;
}

const DIAGRAM_FENCE = /^\s*(?:```|~~~)mermaid\b/m;

/**
 * The parts that draw a diagram. The browser checks find a part by what it
 * holds, so a section that grows past the ceiling and is split does not
 * strand them on an address that no longer exists.
 * @param parts - The parts of a split document.
 */
export function partsWithDiagram(parts: readonly DocPart[]): DocPart[] {
  return parts.filter((part) => DIAGRAM_FENCE.test(part.markdown));
}

/**
 * The first part of the section with a title, which is its only part when it
 * is not split.
 * @param parts - The parts of a split document.
 * @param sectionTitle - The section's title as the part reports it.
 * @throws When no section has the title.
 */
export function firstPartOf(
  parts: readonly DocPart[],
  sectionTitle: string,
): DocPart {
  const first = parts.find((part) => part.sectionTitle === sectionTitle);
  if (!first) {
    throw new Error(`The document has no section titled "${sectionTitle}".`);
  }
  return first;
}

/** A document cut into parts, with nothing lost and nothing repeated but table headers. */
export interface SplitDocument {
  /** The text of the document's first-level heading. */
  readonly title: string;
  /** The text between the title and the first section, verbatim. */
  readonly preamble: string;
  readonly parts: readonly DocPart[];
}

/** A third-level section of a document's preamble, which gets a page of its own. */
export interface PreambleNote {
  /** The note's file name without its extension, unique among the document's pages. */
  readonly stem: string;
  /** The heading's plain text. */
  readonly title: string;
  /** The note's text, verbatim, from its own heading line. */
  readonly markdown: string;
}

const NOTE_HEADING = /^### (.+?)\s*$/;

/**
 * Cuts a preamble at each third-level heading outside a code block: the text
 * before the first one is the lead and each heading starts a note that runs
 * to the next. The lead and the notes, joined, are the preamble.
 * @param preamble - The text between a document's title and its first section.
 * @param taken - Stems the notes must not take, such as those of the parts.
 */
export function splitPreamble(
  preamble: string,
  taken: readonly string[] = [],
): { lead: string; notes: PreambleNote[] } {
  const used = new Set(taken);
  const runs: string[][] = [[]];
  let inFence = false;
  for (const line of linesOf(preamble)) {
    inFence = FENCE.test(line) ? !inFence : inFence;
    if (!inFence && NOTE_HEADING.test(line)) {
      runs.push([]);
    }
    runs[runs.length - 1]?.push(line);
  }
  const [lead = [], ...noteRuns] = runs;
  const notes = noteRuns.map((lines): PreambleNote => {
    const heading = NOTE_HEADING.exec(lines[0] ?? "")?.[1] ?? "";
    const slug = slugifyHeading(heading);
    const stem = used.has(slug) ? `${slug}-notes` : slug;
    used.add(stem);
    return { stem, title: plainHeading(heading), markdown: lines.join("") };
  });
  return { lead: lead.join(""), notes };
}

/** A block that is kept whole, or one row of a table, from which parts are packed. */
interface Unit {
  readonly lines: string[];
  /** Whether a part may not end here: a heading or a table's header. */
  keepWithNext: boolean;
  /** The header of the table a row belongs to, or an empty string. */
  readonly tableHeader: string;
}

function newUnit(
  lines: string[],
  tableHeader = "",
  keepWithNext = false,
): Unit {
  return { lines, keepWithNext, tableHeader };
}

/** The lines of a text, each with its line ending, so that joining them gives the text back. */
function linesOf(text: string): string[] {
  return text.split(/(?<=\n)/);
}

/**
 * Cuts the lines of a section into blocks that stay whole: a heading, a code
 * block, a paragraph or list, a table's header and each of its rows. A blank
 * line ends the block it follows.
 */
function unitsOf(lines: readonly string[]): Unit[] {
  const units: Unit[] = [];
  let prose: Unit | null = null;
  let fenced: Unit | null = null;
  let tableLines = 0;
  let tableHeader = "";
  const last = (): Unit => units[units.length - 1] ?? newUnit([]);
  for (const line of lines) {
    if (fenced) {
      fenced.lines.push(line);
      fenced = FENCE.test(line) ? null : fenced;
      continue;
    }
    if (FENCE.test(line)) {
      fenced = newUnit([line]);
      units.push(fenced);
      prose = null;
      tableLines = 0;
      continue;
    }
    if (line.trim() === "") {
      last().lines.push(line);
      prose = null;
      tableLines = 0;
      continue;
    }
    if (TABLE_LINE.test(line)) {
      tableLines += 1;
      prose = null;
      if (tableLines === 1) {
        units.push(newUnit([line], "", true));
        tableHeader = line;
      } else if (tableLines === 2) {
        last().lines.push(line);
        tableHeader += line;
      } else {
        units.push(newUnit([line], tableHeader));
      }
      continue;
    }
    tableLines = 0;
    if (HEADING.test(line)) {
      units.push(newUnit([line], "", true));
      prose = null;
    } else if (prose) {
      prose.lines.push(line);
    } else {
      prose = newUnit([line]);
      units.push(prose);
    }
  }
  return units;
}

interface Chunk {
  readonly text: string;
  readonly tableHeader: string;
}

/**
 * Packs the blocks of one section into runs of about the same size, each under
 * the ceiling where its blocks allow. A run that starts inside a table repeats
 * the table's header, and no run ends on a heading or a table's header.
 */
function chunksOf(units: readonly Unit[], ceiling: number): Chunk[] {
  const sizeOf = (unit: Unit): number => byteLength(unit.lines.join(""));
  const total = units.reduce((sum, unit) => sum + sizeOf(unit), 0);
  const target = total / Math.max(1, Math.ceil(total / ceiling));
  const chunks: Chunk[] = [];
  let current: Unit[] = [];
  let header = "";
  let size = 0;
  const close = (): void => {
    chunks.push({
      text: current.flatMap((unit) => unit.lines).join(""),
      tableHeader: header,
    });
    current = [];
    header = "";
    size = 0;
  };
  for (const unit of units) {
    const unitSize = sizeOf(unit);
    const previous = current[current.length - 1];
    if (
      previous &&
      !previous.keepWithNext &&
      (size >= target || size + unitSize > ceiling)
    ) {
      close();
    }
    if (current.length === 0 && unit.tableHeader !== "") {
      header = unit.tableHeader;
      size += byteLength(header);
    }
    current.push(unit);
    size += unitSize;
  }
  if (current.length > 0) {
    close();
  }
  return chunks;
}

/**
 * What a part covers: see {@link DocPart.topics}. A table's header row is not
 * a topic, and nothing inside a code block is.
 */
export function topicsOf(markdown: string): string[] {
  const topics: string[] = [];
  const lines = markdown.split("\n");
  let inFence = false;
  lines.forEach((line, index) => {
    if (FENCE.test(line)) {
      inFence = !inFence;
      return;
    }
    if (inFence) {
      return;
    }
    const topic =
      SUBHEADING.exec(line)?.[1] ??
      rowName(line, lines[index + 1]) ??
      LEAD_IN.exec(line)?.[1];
    const plain = plainHeading(topic ?? "").replace(TRAILING_STOP, "");
    if (plain !== "") {
      topics.push(plain);
    }
  });
  return topics;
}

/** The first cell of a table row, or nothing for a line that is not a row or is a table's header. */
function rowName(line: string, next = ""): string | undefined {
  if (TABLE_SEPARATOR.test(next.trim())) {
    return undefined;
  }
  return TABLE_LINE.test(line) && !TABLE_SEPARATOR.test(line.trim())
    ? TABLE_ROW.exec(line.trim())?.[1]
    : undefined;
}

/**
 * The title of one part of a section that was cut: the range of topics the
 * part covers, after the section's title when both fit in
 * {@link TITLE_MAX_LENGTH}, or the part's place when it has no topic. The
 * description of the page always names the section.
 */
function titleOfPart(
  sectionTitle: string,
  topics: readonly string[],
  run: number,
  runs: number,
): string {
  const [first, ...rest] = topics;
  if (first === undefined) {
    return `${sectionTitle} (part ${run} of ${runs})`;
  }
  const last = rest.at(-1);
  const range = last === undefined ? first : `${first} to ${last}`;
  const title = `${sectionTitle}: ${range}`;
  return title.length <= TITLE_MAX_LENGTH ? title : range;
}

/** The lines of a document from its title on: where its title and each section start, outside code blocks. */
function outline(lines: readonly string[]): {
  title: number;
  sections: number[];
} {
  let inFence = false;
  let title = -1;
  const sections: number[] = [];
  lines.forEach((line, index) => {
    if (FENCE.test(line)) {
      inFence = !inFence;
    } else if (inFence) {
      return;
    } else if (title < 0 && TITLE.test(line)) {
      title = index;
    } else if (title >= 0 && SECTION.test(line)) {
      sections.push(index);
    }
  });
  return { title, sections };
}

/**
 * Cuts a repository document into parts by heading. The rule: one part for
 * each second-level section, and the text between the title and the first
 * section (the preamble) kept apart. A section over `ceiling` is cut further,
 * between its blocks (a heading, a code block, a paragraph or list, a table
 * row), into runs of about equal size that are numbered; a run that starts
 * inside a table repeats the table's header. The same text always gives the
 * same parts, the parts hold the text verbatim, and the preamble and the
 * parts, joined, are the document after its title line.
 * @param text - The document's Markdown.
 * @param ceiling - The most bytes a part holds, {@link PART_CEILING} by default.
 * @throws When the document has no first-level heading, has text before it,
 *   or has a code fence of more than three characters. A heading underlined
 *   with `=` or `-` is not read as a heading and stays inside its section.
 */
export function splitDocument(
  text: string,
  ceiling: number = PART_CEILING,
): SplitDocument {
  const lines = linesOf(text);
  if (lines.some((line) => LONG_FENCE.test(line))) {
    throw new Error(
      "The document has a code fence of more than three characters, which the splitter does not read.",
    );
  }
  const { title, sections } = outline(lines);
  const titleLine = lines[title] ?? "";
  if (title < 0) {
    throw new Error("The document has no title (a first-level heading).");
  }
  if (lines.slice(0, title).some((line) => line.trim() !== "")) {
    throw new Error(
      "The document has text before the title, which would be lost.",
    );
  }
  const used = new Set<string>();
  const titles = new Set<string>();
  const titleFor = (wanted: string, run: number, runs: number): string => {
    const unique = titles.has(wanted)
      ? `${wanted} (part ${run} of ${runs})`
      : wanted;
    titles.add(unique);
    return unique;
  };
  const stemFor = (wanted: string): string => {
    let stem = wanted;
    for (let number = 2; used.has(stem); number += 1) {
      stem = `${wanted}-${number}`;
    }
    used.add(stem);
    return stem;
  };
  const parts = sections.flatMap((start, index) => {
    const sectionLines = lines.slice(
      start,
      sections[index + 1] ?? lines.length,
    );
    const heading = SECTION.exec(sectionLines[0] ?? "")?.[1] ?? "";
    const sectionTitle = plainHeading(heading);
    const slug = slugifyHeading(heading);
    const chunks = chunksOf(unitsOf(sectionLines), ceiling);
    return chunks.map((chunk, run): DocPart => {
      const split = chunks.length > 1;
      const topics = topicsOf(chunk.text);
      const named = titleOfPart(sectionTitle, topics, run + 1, chunks.length);
      return {
        stem: stemFor(split ? `${slug}-part-${run + 1}` : slug),
        title: !split ? sectionTitle : titleFor(named, run + 1, chunks.length),
        sectionTitle,
        part: run + 1,
        parts: chunks.length,
        topics,
        markdown: chunk.text,
        tableHeader: chunk.tableHeader,
        bytes: byteLength(chunk.tableHeader + chunk.text),
      };
    });
  });
  return {
    title: plainHeading(TITLE.exec(titleLine)?.[1] ?? ""),
    preamble: lines.slice(title + 1, sections[0] ?? lines.length).join(""),
    parts,
  };
}
