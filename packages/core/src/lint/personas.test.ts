// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { parse } from "yaml";

/**
 * Keeps `docs/guides/personas.md` usable as the reference that product
 * discovery and UX design point to: every persona has the same parts, every
 * repository path it cites exists, every adoption journey step names the
 * document that serves it and the check that proves it (or an open issue for
 * the gap), and the feature request form offers exactly these personas.
 */

const REPO = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../../..",
);
const PERSONAS_PATH = "docs/guides/personas.md";
const FEATURE_FORM_PATH = ".github/ISSUE_TEMPLATE/feature_request.yml";
/** The sections after the personas, in order. Everything before them is a persona. */
const CLOSING_SECTIONS = [
  "Who MapCairn is not for",
  "Journeys",
  "Evidence and signals",
  "How to use these",
];
/** The parts every persona has, as bold lead-ins. */
const PERSONA_PARTS = [
  "Who.",
  "Trying to do.",
  "Top tasks.",
  "Needs.",
  "Would leave if.",
  "Not for them.",
];
/** The answer on the feature request form for someone who is none of the personas. */
const OTHER_ANSWER = "Someone else";
/** A step with no check names the open issue that covers the gap. */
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

/** The headings of the persona sections: every section before the closing ones. */
function personaNames(all: Map<string, string>): string[] {
  return [...all.keys()].filter((name) => !CLOSING_SECTIONS.includes(name));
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
const names = personaNames(bySection);

describe("personas", () => {
  it("has the closing sections in order after the personas", () => {
    const headings = [...bySection.keys()];
    expect(headings.slice(-CLOSING_SECTIONS.length)).toEqual(CLOSING_SECTIONS);
  });

  it("has between four and six personas", () => {
    expect(names.length).toBeGreaterThanOrEqual(4);
    expect(names.length).toBeLessThanOrEqual(6);
  });

  it.each(names)("gives the %s every part, once", (name) => {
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

  it("has a step for each of the four adoption stages", () => {
    const stages = new Set(rows.map((row) => row[1]));
    expect([...stages].sort()).toEqual(
      ["Customise", "Evaluate", "First map", "Upgrade"].sort(),
    );
  });

  it("names a persona for each route", () => {
    const unknown = rows
      .map((row) => row[0] ?? "")
      .filter((cell) => !names.includes(cell));
    expect(unknown).toEqual([]);
  });

  it.each(rows.map((row) => [`${row[0]}, ${row[1]}`, row] as const))(
    "gives %s a document and a check or an open issue",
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
