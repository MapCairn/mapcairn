// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { compile, processVanillaFile } from "@vanilla-extract/integration";
import { describe, expect, it } from "vitest";
import { createThemeStylesheet } from "./createThemeStylesheet";
import { tokens } from "./tokens.css";

const here = dirname(fileURLToPath(import.meta.url));

/** The committed list of every token custom property, one name for each token. */
const listed = JSON.parse(
  readFileSync(resolve(here, "fixtures/tokenProperties.json"), "utf8"),
) as string[];

/** The committed stylesheet `createThemeStylesheet` wrote for {@link hostTheme}. */
const fixtureStylesheet = readFileSync(
  resolve(here, "fixtures/themeStylesheet.css"),
  "utf8",
);

/**
 * The override the fixture stylesheet came from: a colour, a font and a shape,
 * so the fixture exercises each kind of property the generator writes.
 */
const hostTheme = {
  colour: {
    light: { accent: "#0b5c3a", accentTint: "#d9efe4" },
    dark: { accent: "#7fd9aa", accentTint: "#17382a" },
  },
  fontFamily: '"Source Serif 4", serif',
  shape: "round",
} as const;

/** The custom property names behind every leaf of the contract. */
function contractProperties(value: unknown): string[] {
  if (typeof value === "string") {
    return [/^var\((--[\w-]+)\)$/.exec(value)?.[1] ?? value];
  }
  return Object.values(value as Record<string, unknown>).flatMap(
    contractProperties,
  );
}

/** Every custom property a stylesheet sets, such as `--mapcairn-colour-text`. */
function setProperties(css: string): Set<string> {
  return new Set([...css.matchAll(/(--[\w-]+)\s*:/g)].map((m) => m[1] ?? ""));
}

/** Compiles `tokens.css.ts` the way a build does, with the given name style. */
async function emitted(identOption: "debug" | "short"): Promise<string> {
  const filePath = resolve(here, "tokens.css.ts");
  const compiled = await compile({ filePath, cwd: resolve(here, "..") });
  return processVanillaFile({
    source: compiled.source,
    filePath,
    identOption,
    serializeVirtualCssPath: async ({ source }) => `/*css*/${source}\n`,
  });
}

describe("token custom property names", () => {
  it("are the committed list, so a rename is a reviewed change and a breaking one", () => {
    expect(contractProperties(tokens)).toEqual(listed);
    expect(new Set(listed).size).toBe(listed.length);
  });

  it("are readable names under the mapcairn prefix, built from the token's path", () => {
    expect(tokens.colour.surface).toBe("var(--mapcairn-colour-surface)");
    expect(tokens.type.small.lineHeight).toBe(
      "var(--mapcairn-type-small-lineHeight)",
    );
    expect(tokens.type.nonLatin.lineHeight.title).toBe(
      "var(--mapcairn-type-nonLatin-lineHeight-title)",
    );
    for (const name of listed) {
      expect(name).toMatch(/^--mapcairn-[a-zA-Z]+(-[a-zA-Z]+)+$/);
    }
  });

  it("do not depend on how a build names things, so a rebuild or a new version keeps them", async () => {
    const debug = setProperties(await emitted("debug"));
    const short = setProperties(await emitted("short"));
    expect([...short].sort()).toEqual([...debug].sort());
    expect([...short].sort()).toEqual([...listed].sort());
  });
});

describe("a generated theme stylesheet", () => {
  it("is the committed one, so a change to what the generator writes is a reviewed change", () => {
    const result = createThemeStylesheet(hostTheme, { scope: ".brand" });
    expect(result.ok).toBe(true);
    expect(result.css).toBe(fixtureStylesheet);
  });

  it("sets only properties the tokens define, so a stylesheet generated on an earlier 1.x build keeps working", () => {
    const written = setProperties(fixtureStylesheet);
    expect(written.size).toBeGreaterThan(0);
    for (const name of written) {
      expect(listed, name).toContain(name);
    }
  });

  it("covers a colour, the font and each radius", () => {
    const written = setProperties(fixtureStylesheet);
    for (const name of [
      "--mapcairn-colour-accent",
      "--mapcairn-type-family",
      "--mapcairn-radius-pill",
      "--mapcairn-radius-sheet",
      "--mapcairn-radius-control",
      "--mapcairn-radius-inner",
    ]) {
      expect(written.has(name), name).toBe(true);
    }
  });
});
