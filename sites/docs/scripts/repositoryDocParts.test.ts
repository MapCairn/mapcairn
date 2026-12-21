// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  firstPartOf,
  headingsOf,
  PART_CEILING,
  partsWithDiagram,
  slugifyHeading,
  splitDocument,
  splitPreamble,
  TITLE_MAX_LENGTH,
} from "./repositoryDocParts";

const SOURCE = [
  "# Title",
  "",
  "Opening line.",
  "",
  "### Aside",
  "",
  "Aside text.",
  "",
  "## First section",
  "",
  "First text. More.",
  "",
  "```md",
  "## Not a heading",
  "```",
  "",
  "## Second `code` section",
  "",
  "| Name | What |",
  "| ---- | ---- |",
  "| `a`  | one  |",
  "",
  "## First section",
  "",
  "Same title again.",
  "",
].join("\n");

const textOf = (path: string): string =>
  readFileSync(fileURLToPath(new URL(path, import.meta.url)), "utf8");

/** What a split holds in order, with the table headers that continuation parts repeat taken out. */
function rejoin(split: ReturnType<typeof splitDocument>): string {
  return `${split.preamble}${split.parts.map((part) => part.markdown).join("")}`;
}

/** The text after the document's own title line, which the split does not keep. */
function afterTitle(text: string): string {
  return text.slice(text.indexOf("\n") + 1);
}

describe("slugifyHeading", () => {
  it("makes the id the framework gives a heading", () => {
    expect(slugifyHeading("Layers and dependency rules")).toBe(
      "layers-and-dependency-rules",
    );
    expect(slugifyHeading("What the lint checks, and where")).toBe(
      "what-the-lint-checks-and-where",
    );
    expect(slugifyHeading("The `Sheet` [link](x.md) (and 2 more)")).toBe(
      "the-sheet-link-and-2-more",
    );
  });
});

describe("splitDocument", () => {
  const split = splitDocument(SOURCE);

  it("takes the title and keeps the text before the first section as the preamble", () => {
    expect(split.title).toBe("Title");
    expect(split.preamble).toBe(
      "\nOpening line.\n\n### Aside\n\nAside text.\n\n",
    );
  });

  it("makes one part for each second-level heading outside a code block", () => {
    expect(split.parts.map((part) => part.title)).toEqual([
      "First section",
      "Second code section",
      "First section",
    ]);
  });

  it("gives each part a unique stem, numbering a repeated title", () => {
    expect(split.parts.map((part) => part.stem)).toEqual([
      "first-section",
      "second-code-section",
      "first-section-2",
    ]);
  });

  it("loses and repeats no text: the preamble and the parts, joined, are the source after its title", () => {
    expect(rejoin(split)).toBe(afterTitle(SOURCE));
  });

  it("is the same every time", () => {
    expect(splitDocument(SOURCE)).toEqual(split);
  });

  it("refuses a document with no title", () => {
    expect(() => splitDocument("Body only.\n")).toThrow(/title/);
  });

  it("makes no part of a document with no sections", () => {
    const only = splitDocument("# T\n\nText.\n");
    expect(only.parts).toEqual([]);
    expect(only.preamble).toBe("\nText.\n");
  });
});

describe("the title and topics of a part of a split section", () => {
  const row = (name: string): string => `| \`${name}\` | ${"x".repeat(60)} |`;
  const table = (names: string[]): string[] => [
    "| Name | What |",
    "| ---- | ---- |",
    ...names.map(row),
  ];
  const source = [
    "# T",
    "",
    "## Big",
    "",
    "Opening prose.",
    "",
    ...table(["Alpha", "Beta", "Gamma", "Delta", "Epsilon", "Zeta"]),
    "",
    "### A subsection",
    "",
    "**Lead-in.** Some prose.",
    "",
    "Plain paragraph.",
    "",
  ].join("\n");
  const parts = splitDocument(source, 250).parts;

  it("names the first and last topic of the part, taking a table row by its first cell and never its header", () => {
    expect(parts[0]?.title).toBe("Big: Alpha to Beta");
    expect(parts[1]?.topics.at(0)).toBe("Gamma");
    for (const part of parts) {
      expect(part.topics).not.toContain("Name");
    }
  });

  it("reads a heading and a bold lead-in as topics beside table rows", () => {
    expect(parts[2]?.topics).toEqual([
      "Epsilon",
      "Zeta",
      "A subsection",
      "Lead-in",
    ]);
    expect(parts[2]?.title).toBe("Big: Epsilon to Lead-in");
  });

  it("falls back to the part's place when it has no topic, and keeps no two titles alike", () => {
    const bare = splitDocument(
      `# T\n\n## Big\n\n${Array.from({ length: 12 }, (_, i) => `Paragraph ${i} ${"z".repeat(60)}.\n`).join("\n")}`,
      300,
    ).parts;
    expect(bare.length).toBeGreaterThan(2);
    expect(bare.every((part) => part.topics.length === 0)).toBe(true);
    expect(new Set(bare.map((part) => part.title)).size).toBe(bare.length);
    expect(bare[1]?.title).toBe(`Big (part 2 of ${bare.length})`);
  });

  it("does not change a part's address", () => {
    expect(parts.map((part) => part.stem)).toEqual(
      parts.map((_, index) => `big-part-${index + 1}`),
    );
  });

  it("is deterministic", () => {
    expect(splitDocument(source, 250)).toEqual(splitDocument(source, 250));
  });
});

describe("the real documents' parts", () => {
  for (const file of ["ARCHITECTURE.md", "DESIGN.md"]) {
    const split = splitDocument(
      readFileSync(
        fileURLToPath(new URL(`../../../${file}`, import.meta.url)),
        "utf8",
      ),
    );
    it(`${file}: no two parts share a title, and each is short enough for a sidebar`, () => {
      const titles = split.parts.map((part) => part.title);
      expect(new Set(titles).size).toBe(titles.length);
      for (const title of titles) {
        expect(title.length).toBeLessThanOrEqual(TITLE_MAX_LENGTH);
      }
    });
  }
});

describe("splitDocument, over the ceiling", () => {
  const rows = Array.from(
    { length: 30 },
    (_, index) => `| \`row${index}\` | ${"x".repeat(40)} |`,
  );
  const source = [
    "# T",
    "",
    "## Big",
    "",
    "Lead paragraph.",
    "",
    "| Name | What |",
    "| ---- | ---- |",
    ...rows,
    "",
    "### After",
    "",
    "Tail paragraph.",
    "",
    "## Small",
    "",
    "Short.",
    "",
  ].join("\n");
  const ceiling = 600;
  const split = splitDocument(source, ceiling);
  const big = split.parts.filter((part) => part.sectionTitle === "Big");

  it("splits the section into numbered parts and leaves a section under the ceiling whole", () => {
    expect(big.length).toBeGreaterThan(2);
    expect(big.map((part) => part.part)).toEqual(
      big.map((_, index) => index + 1),
    );
    expect(big.map((part) => part.stem)).toEqual(
      big.map((_, index) => `big-part-${index + 1}`),
    );
    expect(split.parts.at(-1)?.title).toBe("Small");
  });

  it("splits a table between its rows and repeats its header in each later part", () => {
    expect(big[0]?.tableHeader).toBe("");
    for (const part of big.slice(1)) {
      if (part.markdown.startsWith("|")) {
        expect(part.tableHeader).toBe("| Name | What |\n| ---- | ---- |\n");
      }
    }
    expect(big.some((part) => part.tableHeader !== "")).toBe(true);
  });

  it("keeps every part within the ceiling, counting the repeated header", () => {
    for (const part of split.parts) {
      expect(part.bytes).toBe(
        Buffer.byteLength(part.tableHeader + part.markdown),
      );
      expect(part.bytes).toBeLessThanOrEqual(ceiling);
    }
  });

  it("loses and repeats no text", () => {
    expect(rejoin(split)).toBe(afterTitle(source));
  });

  it("never ends a part on a heading or on a table's header", () => {
    for (const part of big) {
      expect(part.markdown.trimEnd().split("\n").at(-1)).not.toMatch(/^#+ /);
      expect(part.markdown.trimEnd().split("\n").at(-1)).not.toBe(
        "| ---- | ---- |",
      );
    }
  });

  it("numbers the parts of a section, and each knows its place", () => {
    expect(big.map((part) => [part.part, part.parts])).toEqual(
      big.map((_, index) => [index + 1, big.length]),
    );
  });

  it("does not cut a code block", () => {
    const code = `# T\n\n## A\n\n\`\`\`ts\n${"const a = 1;\n".repeat(100)}\`\`\`\n\nAfter.\n`;
    const cut = splitDocument(code, 300);
    expect(rejoin(cut)).toBe(afterTitle(code));
    for (const part of cut.parts) {
      expect(part.markdown.split("```").length - 1).toBeLessThanOrEqual(2);
      expect((part.markdown.split("```").length - 1) % 2).toBe(0);
    }
  });
});

describe("splitDocument, edge cases", () => {
  const bytesOf = (text: string): number => Buffer.byteLength(text);

  it("counts bytes, not characters, so multibyte text splits at the ceiling", () => {
    const paragraph = `${"é".repeat(150)}\n\n`;
    const source = `# T\n\n## A\n\n${paragraph}${paragraph}${paragraph}`;
    const split = splitDocument(source, 500);
    expect(split.parts.length).toBeGreaterThan(1);
    for (const part of split.parts) {
      expect(part.bytes).toBe(bytesOf(part.tableHeader + part.markdown));
      expect(part.bytes).toBeLessThanOrEqual(500);
    }
    expect(rejoin(split)).toBe(afterTitle(source));
  });

  it("keeps a section of exactly the ceiling whole and cuts one a byte over", () => {
    const section = `## A\n\n${"a".repeat(40)}\n\n${"b".repeat(40)}\n`;
    const source = `# T\n\n${section}`;
    expect(splitDocument(source, bytesOf(section)).parts).toHaveLength(1);
    expect(splitDocument(source, bytesOf(section) - 1).parts).toHaveLength(2);
  });

  it("terminates on a table whose header alone is over the ceiling, one row to a part", () => {
    const header = `| ${"H".repeat(120)} |\n| ${"-".repeat(120)} |\n`;
    const rows = Array.from({ length: 4 }, (_, index) => `| r${index} |\n`);
    const source = `# T\n\n## A\n\n${header}${rows.join("")}`;
    const split = splitDocument(source, 100);
    expect(split.parts.length).toBeGreaterThanOrEqual(4);
    expect(rejoin(split)).toBe(afterTitle(source));
  });

  it("does not take a heading inside a ~~~ fence for a section", () => {
    const source = "# T\n\n## A\n\n~~~md\n## Not a section\n~~~\n\n## B\n\nx\n";
    expect(splitDocument(source).parts.map((part) => part.title)).toEqual([
      "A",
      "B",
    ]);
  });

  it("refuses text before the title, which would otherwise be lost", () => {
    expect(() => splitDocument("Lost words.\n\n# T\n\n## A\n\nx\n")).toThrow(
      /before the title/,
    );
    expect(splitDocument("\n\n# T\n\n## A\n\nx\n").parts).toHaveLength(1);
  });

  it("refuses a fence of more than three characters, which it does not read", () => {
    expect(() => splitDocument("# T\n\n## A\n\n````md\n```\n````\n")).toThrow(
      /fence/,
    );
  });

  it("does not take an underlined (setext) heading for a section, and loses nothing", () => {
    const source = "# T\n\n## A\n\nUnderlined\n---------\n\ntext\n";
    const split = splitDocument(source);
    expect(split.parts).toHaveLength(1);
    expect(rejoin(split)).toBe(afterTitle(source));
  });
});

describe("headingsOf", () => {
  it("lists the headings outside code blocks with their level, text and id", () => {
    expect(headingsOf("## A b\n\n```\n### no\n```\n\n### C `d`\n")).toEqual([
      { level: 2, text: "A b", id: "a-b" },
      { level: 3, text: "C d", id: "c-d" },
    ]);
  });
});

describe("splitPreamble", () => {
  const preamble = [
    "\nOpening line.\n",
    "\n### First note\n\nFirst text.\n\n#### Deeper\n\nDeeper text.\n",
    "\n```md\n### Not a heading\n```\n",
    "\n### Second note\n\nSecond text.\n",
  ].join("");

  it("keeps the text before the first third-level heading and cuts a note at each one", () => {
    const { lead, notes } = splitPreamble(preamble);
    expect(lead).toBe("\nOpening line.\n\n");
    expect(notes.map((note) => note.title)).toEqual([
      "First note",
      "Second note",
    ]);
    expect(notes[0]?.markdown).toContain("#### Deeper");
    expect(notes[0]?.markdown).toContain("### Not a heading");
    expect(notes.map((note) => note.stem)).toEqual([
      "first-note",
      "second-note",
    ]);
  });

  it("loses no text and repeats none", () => {
    const { lead, notes } = splitPreamble(preamble);
    expect(lead + notes.map((note) => note.markdown).join("")).toBe(preamble);
  });

  it("gives a note a stem that none of the taken ones has", () => {
    const { notes } = splitPreamble("\n### Tokens\n\nx\n", ["tokens"]);
    expect(notes[0]?.stem).toBe("tokens-notes");
  });

  it("has no notes in a preamble without a third-level heading", () => {
    expect(splitPreamble("\nJust text.\n")).toEqual({
      lead: "\nJust text.\n",
      notes: [],
    });
  });
});

describe("the repository documents", () => {
  const documents = ["../../../ARCHITECTURE.md", "../../../DESIGN.md"];

  it.each(documents)(
    "%s splits with every part within the ceiling and no text lost",
    (path) => {
      const text = textOf(path);
      const split = splitDocument(text);
      expect(rejoin(split)).toBe(afterTitle(text));
      for (const part of split.parts) {
        expect(part.bytes).toBeLessThanOrEqual(PART_CEILING);
      }
    },
  );

  it.each(documents)(
    "%s has every heading in exactly one part, or its preamble",
    (path) => {
      const text = textOf(path);
      const split = splitDocument(text);
      const inParts = [
        ...headingsOf(split.preamble),
        ...split.parts.flatMap((part) => headingsOf(part.markdown)),
      ];
      expect(inParts.map((heading) => heading.text)).toEqual(
        headingsOf(afterTitle(text)).map((heading) => heading.text),
      );
    },
  );

  it("splits the two documents into parts a phone and a model's context can read", () => {
    expect(PART_CEILING).toBeLessThanOrEqual(40_000);
    for (const path of documents) {
      const split = splitDocument(textOf(path));
      expect(split.parts.length).toBeGreaterThan(5);
    }
  });

  it("has unique stems", () => {
    for (const path of documents) {
      const stems = splitDocument(textOf(path)).parts.map((part) => part.stem);
      expect(new Set(stems).size).toBe(stems.length);
    }
  });
});

describe("finding parts for the browser checks", () => {
  const filler = (word: string): string =>
    Array.from({ length: 80 }, () => `${word} text.\n\n`).join("");
  const document = (diagramBefore: boolean): string =>
    [
      "# Title\n\n",
      "## Ports\n\n",
      filler("ports"),
      "## Layers\n\n",
      diagramBefore ? "```mermaid\nflowchart TD\n  a --> b\n```\n\n" : "",
      filler("layers"),
      diagramBefore ? "" : "```mermaid\nflowchart TD\n  a --> b\n```\n\n",
      filler("more layers"),
    ].join("");

  it("finds the part with the diagram whichever part of its section holds it", () => {
    for (const before of [true, false]) {
      const split = splitDocument(document(before), 600);
      expect(
        split.parts.filter((part) => part.sectionTitle === "Layers").length,
      ).toBeGreaterThan(1);
      const found = partsWithDiagram(split.parts);
      expect(found).toHaveLength(1);
      expect(found[0]?.sectionTitle).toBe("Layers");
      expect(found[0]?.markdown).toContain("```mermaid");
    }
  });

  it("finds the same part by its stem when the section is not split", () => {
    const split = splitDocument(document(true), 1_000_000);
    expect(partsWithDiagram(split.parts).map((part) => part.stem)).toEqual([
      "layers",
    ]);
  });

  it("gives the first part of a section, split or not", () => {
    expect(
      firstPartOf(splitDocument(document(true), 600).parts, "Ports").stem,
    ).toBe("ports-part-1");
    expect(
      firstPartOf(splitDocument(document(true), 1_000_000).parts, "Ports").stem,
    ).toBe("ports");
  });

  it("says so when a section is missing", () => {
    expect(() =>
      firstPartOf(splitDocument(document(true)).parts, "Nowhere"),
    ).toThrow(/Nowhere/);
  });
});
