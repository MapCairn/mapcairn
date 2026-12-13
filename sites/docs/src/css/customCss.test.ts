// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const CSS = readFileSync(new URL("./custom.css", import.meta.url), "utf8");
/** The stylesheet without its comments, so a word in a comment is not a finding. */
const RULES = CSS.replace(/\/\*[\s\S]*?\*\//g, "");

describe("custom.css", () => {
  it("holds no colour of its own: every colour is a token alias or a keyword", () => {
    expect(RULES).not.toMatch(/#[0-9a-f]{3,8}\b/i);
    expect(RULES).not.toMatch(
      /\b(?:rgba?|hsla?|oklch|oklab|lab|lch|hwb|color)\(/i,
    );
  });

  it("sets no font size, line height or radius from a literal number", () => {
    for (const property of ["font-size", "line-height", "border-radius"]) {
      const literal = new RegExp(
        `${property}:\\s*[0-9.]+(?:px|rem|em)?\\s*;`,
        "g",
      );
      expect(RULES.match(literal) ?? [], property).toEqual([]);
    }
  });

  it("uses no !important", () => {
    expect(RULES).not.toContain("!important");
  });

  it("applies the blur token as the whole filter, because the token is a complete value", () => {
    expect(RULES).not.toMatch(/blur\(\s*var\(/);
    expect(RULES).toMatch(/backdrop-filter:\s*var\(--mc-effect-blur\)/);
  });

  it("shows the header links only where the framework's drawer toggle is hidden", () => {
    expect(RULES).toMatch(
      /@media \(max-width: 996px\)\s*{[^}]*\.header-nav\s*{\s*display:\s*none/,
    );
  });

  it("never clips the header links' focus ring by scrolling their row", () => {
    const rules = RULES.match(/\.header-nav\s*{[^}]*}/g) ?? [];
    expect(rules.join("")).not.toMatch(/overflow/);
  });

  it("gives the link to a page's Markdown copy a target of the project's minimum size", () => {
    expect(RULES).toMatch(
      /\.footer__link-item,\s*\.view-as-markdown a\s*{[^}]*min-height:\s*var\(--mc-size-min-target\)/,
    );
  });

  it("scrolls a wide table inside its own box", () => {
    expect(RULES).toMatch(/\.table-scroll\s*{[^}]*overflow-x:\s*auto/);
  });

  it("shows the code blocks' copy button without a hover, for touch and keyboard", () => {
    expect(RULES).toMatch(
      /\.theme-code-block[^{]*\[class\*="buttonGroup"\] button[^{]*{[^}]*opacity:\s*1/,
    );
  });

  it("colours every class a drawn diagram carries, and shrinks it to the column without a minimum width or a scroll box", () => {
    for (const name of ["group", "node", "edge", "arrow", "text", "title"]) {
      expect(RULES, name).toMatch(new RegExp(`\\.flowchart-${name}\\b`));
    }
    const rules = RULES.match(/\.flowchart(-svg)?\s*{[^}]*}/g) ?? [];
    expect(rules.join("")).toMatch(/max-width:\s*100%/);
    expect(rules.join("")).not.toMatch(/min-width|overflow/);
  });

  it("lines the roadmap lanes up on shared rows", () => {
    expect(RULES).toMatch(/grid-template-rows:\s*subgrid/);
  });

  it("draws every roadmap card alike, with no accent edge on the first lane's cards, because the lane's name already says Now", () => {
    expect(RULES).not.toMatch(/\.roadmap__lane:first-child/);
    const cards = RULES.match(/\.roadmap__card\s*{[^}]*}/g) ?? [];
    expect(cards.length).toBeGreaterThan(0);
    expect(cards.join("")).not.toMatch(/accent/);
  });

  it("draws the roadmap bar at least as thick as a small step", () => {
    expect(RULES).toMatch(
      /\.roadmap__bar\s*{[^}]*height:\s*var\(--mc-space-sm\)/,
    );
  });

  it("colours every syntax role of the palette from its property, on the highlighter's token classes", async () => {
    const { tokenValues } = await import("@mapcairn/theme");
    const roles = Object.keys(tokenValues.syntaxPalette.light);
    expect(roles.length).toBeGreaterThan(0);
    for (const role of roles) {
      const name = role.replace(/[A-Z]/g, (l) => `-${l.toLowerCase()}`);
      const rule = RULES.match(
        new RegExp(`([^{}]*)\\{[^}]*color:\\s*var\\(--mc-syntax-${name}\\)`),
      );
      expect(rule, role).not.toBeNull();
      expect(rule?.[1], role).toContain(".token.");
    }
  });

  it("draws a highlighted line on the accent tint, whose contrast the palette test checks", () => {
    expect(RULES).toMatch(
      /--docusaurus-highlighted-code-line-bg:\s*var\(--mc-colour-accent-tint\)/,
    );
  });

  it("names only token aliases that the generated stylesheets define", async () => {
    const { tokens, tokenValues } = await import("@mapcairn/theme");
    const { buildThemeCss } = await import("../../scripts/themeCss");
    const { buildSyntaxCss } = await import("../../scripts/syntaxCss");
    const defined = new Set(
      [
        ...buildThemeCss(tokens).matchAll(/(--mc-[\w-]+):/g),
        ...buildSyntaxCss(tokenValues.syntaxPalette).matchAll(
          /(--mc-[\w-]+):/g,
        ),
      ].map((m) => m[1]),
    );
    const used = [...RULES.matchAll(/var\((--mc-[\w-]+)\)/g)].map((m) => m[1]);
    expect(used.length).toBeGreaterThan(20);
    expect(used.filter((name) => !defined.has(name))).toEqual([]);
  });
});
