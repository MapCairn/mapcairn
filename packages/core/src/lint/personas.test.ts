// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { parse } from "yaml";
import {
  personaNames,
  // @ts-expect-error The scripts are dependency-free JavaScript with JSDoc types.
} from "../../../../scripts/personas.mjs";

/**
 * Keeps `docs/guides/personas.md` usable as the reference that product
 * discovery and UX design point to: every persona has the parts the skills
 * read, every repository path it cites exists, every journey stage names the
 * document that serves it and a proof (or the issue for the gap), and the
 * feature request form offers exactly these personas.
 */

const REPO = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../../..",
);
const PERSONAS_PATH = "docs/guides/personas.md";
const FEATURE_FORM_PATH = ".github/ISSUE_TEMPLATE/feature_request.yml";
/** The parts of a persona that `shape-work` and `design-ux` read, as bold lead-ins. */
const PERSONA_PARTS = [
  "Who.",
  "Top tasks.",
  "Would leave if.",
  "Not for them.",
];
/** The answer on the feature request form for someone who is none of the personas. */
const OTHER_ANSWER = "Someone else";
/** A stage with no proof names the issue that covers the gap. */
const NO_CHECK = /^none, #\d+$/;

function read(file: string): string {
  return readFileSync(path.join(REPO, file), "utf8");
}

/** The `## ` sections of a Markdown text, by heading, in order. */
function sections(markdown: string): Map<string, string> {
  const result = new Map<string, string>();
  const parts = markdown.split(/^## /m).slice(1);
  for (const part of parts) {
    const newline = part.indexOf("\n");
    result.set(part.slice(0, newline).trim(), part.slice(newline + 1));
  }
  return result;
}

/** Code spans that look like a path in the repository: a slash, no spaces, no scope, no URL. */
function repositoryPaths(markdown: string): string[] {
  const spans = [...markdown.matchAll(/`([^`\s]+)`/g)].map((m) => m[1] ?? "");
  return spans.filter(
    (span) =>
      span.includes("/") &&
      !span.startsWith("@") &&
      !span.includes("://") &&
      !span.startsWith("<"),
  );
}

/** The body rows of the first Markdown table in a section, as trimmed cells. */
function tableRows(section: string): string[][] {
  const rows = section
    .split("\n")
    .filter((line) => line.trim().startsWith("|"))
    .map((line) =>
      line
        .trim()
        .slice(1, -1)
        .split("|")
        .map((cell) => cell.trim()),
    );
  return rows.slice(2);
}

const personasText = read(PERSONAS_PATH);
const bySection = sections(personasText);
const names: string[] = personaNames(personasText);

describe("personas", () => {
  it("names at least one persona", () => {
    expect(names.length).toBeGreaterThan(0);
  });

  it.each(names)("gives the %s every part the skills read, once", (name) => {
    const body = bySection.get(name) ?? "";
    const missing = PERSONA_PARTS.filter(
      (part) => body.split(`**${part}**`).length !== 2,
    );
    expect(missing).toEqual([]);
  });

  it("cites only repository paths that exist", () => {
    const missing = repositoryPaths(personasText).filter(
      (file) => !existsSync(path.join(REPO, file)),
    );
    expect(missing).toEqual([]);
  });
});

describe("journeys", () => {
  const rows = tableRows(bySection.get("Journeys") ?? "");

  it("has rows", () => {
    expect(rows.length).toBeGreaterThan(0);
  });

  it("names a persona in each row", () => {
    const unknown = rows
      .map((row) => row[0] ?? "")
      .filter((cell) => !names.includes(cell));
    expect(unknown).toEqual([]);
  });

  it.each(rows.map((row) => [`${row[0]}, ${row[1]}`, row] as const))(
    "gives %s a document and a proof or the issue for the gap",
    (_label, row) => {
      const [, , served, proved] = row;
      expect(repositoryPaths(served ?? "").length).toBeGreaterThan(0);
      const hasCheck = repositoryPaths(proved ?? "").length > 0;
      expect(hasCheck || NO_CHECK.test(proved ?? "")).toBe(true);
    },
  );
});

describe("the feature request form", () => {
  it("offers the personas by name and one other answer", () => {
    const form = parse(read(FEATURE_FORM_PATH)) as {
      body: { id?: string; attributes: { options?: string[] } }[];
    };
    const who = form.body.find((field) => field.id === "persona");
    expect(who?.attributes.options).toEqual([...names, OTHER_ANSWER]);
  });
});
