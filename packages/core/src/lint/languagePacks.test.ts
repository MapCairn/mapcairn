// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  moduleReferences,
  // @ts-expect-error The scripts are dependency-free JavaScript with JSDoc types.
} from "../../../../scripts/release/packCheck.mjs";
import { checkMessageCatalogue } from "../messages/checkMessageCatalogue";
import { EN_GB_CATALOGUE } from "../messages/en-GB";
import type { LanguagePack, SdkMessageKey } from "../messages/languagePack";
import { GLOSSARY } from "./glossary";
import { isHostMessageKey } from "./hostKeys";
import {
  LANGUAGE_RULES,
  LONGER_SHARE,
  LONGER_SLACK,
  LONGER_THAN_ENGLISH,
  SAME_AS_ENGLISH,
} from "./languageAllowances";

/**
 * Every language the SDK ships is one file in `src/languages`, and every file
 * there is held to the same rules, so a new language needs no edit here: it
 * needs its allowance lists in `languageAllowances.ts` and its terms in
 * `glossary.ts`.
 */

const SRC = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const REPO = path.resolve(SRC, "../../..");
const LANGUAGES = path.join(SRC, "languages");
const FILES = readdirSync(LANGUAGES).filter((file) => file.endsWith(".ts"));

/** English with the host-only keys left out, which is what a pack is checked against. */
const SDK_ENGLISH: Readonly<Record<string, string>> = Object.fromEntries(
  Object.entries(EN_GB_CATALOGUE).filter(([key]) => !isHostMessageKey(key)),
);

/** The only export of a language file, read through its module. */
async function packOf(file: string): Promise<LanguagePack> {
  const module: Record<string, unknown> = await import(
    path.join(LANGUAGES, file)
  );
  const exported = Object.values(module);
  expect(exported, `${file} has one export`).toHaveLength(1);
  return exported[0] as LanguagePack;
}

function manifestExports(folder: string): Readonly<Record<string, unknown>> {
  return JSON.parse(
    readFileSync(path.join(REPO, "packages", folder, "package.json"), "utf8"),
  ).exports;
}

it("ships at least one language", () => {
  expect(FILES.length).toBeGreaterThan(0);
});

describe.each(FILES)("the language pack %s", (file) => {
  const name = file.replace(/\.ts$/, "");

  it("is named for its tag, in lower case, and has a label", async () => {
    const pack = await packOf(file);
    expect(pack.tag.toLowerCase()).toBe(name);
    expect(pack.label.trim()).not.toBe("");
  });

  it("holds exactly the SDK's keys and passes the catalogue check against English", async () => {
    const pack = await packOf(file);
    expect(Object.keys(pack.messages).sort()).toEqual(
      Object.keys(SDK_ENGLISH).sort(),
    );
    expect(
      checkMessageCatalogue(pack.tag, pack.messages, SDK_ENGLISH, {
        sameAsEnglish: SAME_AS_ENGLISH[pack.tag] ?? {},
      }),
    ).toEqual([]);
  });

  it("has no markup, no line break, no double space and no space at either end of a value", async () => {
    const { messages } = await packOf(file);
    const odd = Object.entries(messages)
      .filter(
        ([, value]) => /[<>\n\r]| {2}/.test(value) || value !== value.trim(),
      )
      .map(([key]) => key);
    expect(odd).toEqual([]);
  });

  it("keeps the rules of its own language", async () => {
    const pack = await packOf(file);
    const broken = (LANGUAGE_RULES[pack.tag] ?? []).flatMap((rule) =>
      Object.entries(pack.messages)
        .filter(([, value]) => rule.breaks(value))
        .map(([key]) => `${key} does not keep the rule: ${rule.description}`),
    );
    expect(broken).toEqual([]);
  });

  it("keeps each value short, within its allowance, so the text stays as brief as the English", async () => {
    const pack = await packOf(file);
    const allowed = LONGER_THAN_ENGLISH[pack.tag] ?? {};
    const tooLong = Object.entries(pack.messages)
      .filter(
        ([key, value]) =>
          value.length >
          LONGER_SHARE * (SDK_ENGLISH[key] ?? "").length + LONGER_SLACK,
      )
      .map(([key]) => key);
    expect(tooLong.filter((key) => !(key in allowed))).toEqual([]);
    expect(
      Object.keys(allowed).filter((key) => !tooLong.includes(key)),
    ).toEqual([]);
  });

  it("imports nothing at run time, so it loads as a module on its own", () => {
    const source = readFileSync(path.join(LANGUAGES, file), "utf8");
    expect(moduleReferences(source)).toEqual([]);
  });

  it("is an entry point of core and of the umbrella, and of nothing else", () => {
    const subpath = `./languages/${name}`;
    expect(manifestExports("core")[subpath]).toEqual({
      "@mapcairn/source": `./src/languages/${file}`,
      types: `./dist/languages-${name}.d.ts`,
      default: `./dist/languages-${name}.js`,
    });
    expect(manifestExports("sdk")[subpath]).toEqual({
      "@mapcairn/source": `./src/languages/${file}`,
      types: `./dist/languages-${name}.d.ts`,
      default: `./dist/languages-${name}.js`,
    });
    for (const other of ["map", "theme", "adapter-maplibre"]) {
      expect(Object.keys(manifestExports(other))).not.toContain(subpath);
    }
  });

  it("uses each glossary term for its concept", async () => {
    const pack = await packOf(file);
    const wrong = GLOSSARY.filter(
      ({ terms }) => terms[pack.tag] !== undefined,
    ).filter(
      ({ anchor, terms }) =>
        !pack.messages[anchor as SdkMessageKey]
          .toLowerCase()
          .includes((terms[pack.tag] ?? "").toLowerCase()),
    );
    expect(wrong.map(({ concept }) => concept)).toEqual([]);
  });
});

describe("the glossary", () => {
  it("names a key English has for each concept, once", () => {
    const anchors = GLOSSARY.map(({ anchor }) => anchor);
    for (const anchor of anchors) {
      expect(EN_GB_CATALOGUE, anchor).toHaveProperty([anchor]);
    }
    expect(new Set(anchors).size).toBe(anchors.length);
  });

  it("holds terms only for languages the SDK ships", () => {
    const tags = new Set(FILES.map((file) => file.replace(/\.ts$/, "")));
    for (const { concept, terms } of GLOSSARY) {
      for (const tag of Object.keys(terms)) {
        expect(tags, `${concept}: ${tag}`).toContain(tag.toLowerCase());
      }
    }
  });
});

describe("the language files", () => {
  it.each(["core", "sdk"])(
    "of %s are all built as standalone copies, one for each language",
    (folder) => {
      const { mapcairn } = JSON.parse(
        readFileSync(
          path.join(REPO, "packages", folder, "package.json"),
          "utf8",
        ),
      );
      expect([...mapcairn.standalone].sort()).toEqual(
        FILES.map((file) => `languages-${file.replace(/\.ts$/, "")}`).sort(),
      );
    },
  );
});

describe("the allowances", () => {
  it("are listed only for languages the SDK ships", () => {
    const tags = new Set(FILES.map((file) => file.replace(/\.ts$/, "")));
    for (const tag of [
      ...Object.keys(SAME_AS_ENGLISH),
      ...Object.keys(LANGUAGE_RULES),
      ...Object.keys(LONGER_THAN_ENGLISH),
    ]) {
      expect(tags).toContain(tag.toLowerCase());
    }
  });
});
