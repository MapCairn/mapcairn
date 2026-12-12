// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { EN_GB_CATALOGUE } from "../messages/en-GB";

/**
 * `MessageKey` is what an adopter of the SDK translates, and after `1.0.0` a
 * key is never removed. So it holds only the keys some SDK package looks up:
 * text only the reference site shows belongs in the host's own catalogue in
 * `packages/web`. A lookup is a string literal, or a template literal that
 * builds a key from a fixed start and a variable part, in the source of
 * `core`, `map`, `adapter-maplibre` or `sdk`.
 */

const REPO = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../../..",
);

const SDK_SOURCE_FOLDERS = [
  "packages/core/src",
  "packages/map/src",
  "packages/adapter-maplibre/src",
  "packages/sdk/src",
];

/** Source files that name keys as data rather than looking them up. */
function isLookupSource(file: string): boolean {
  return (
    /\.tsx?$/.test(file) &&
    !/\.test\.tsx?$/.test(file) &&
    !/(?:^|[\\/])lint[\\/]/.test(file) &&
    !/(?:^|[\\/])messages[\\/]en-GB\.ts$/.test(file) &&
    !/(?:^|[\\/])ports[\\/]messages\.ts$/.test(file)
  );
}

function sdkSources(): string[] {
  return SDK_SOURCE_FOLDERS.flatMap((folder) =>
    readdirSync(path.join(REPO, folder), { recursive: true })
      .map(String)
      .filter(isLookupSource)
      .map((file) => readFileSync(path.join(REPO, folder, file), "utf8")),
  );
}

/** What the sources name: exact keys, and patterns for keys built at run time. */
function lookupsIn(sources: readonly string[]): {
  readonly exact: Set<string>;
  readonly patterns: RegExp[];
} {
  const exact = new Set<string>();
  const patterns: RegExp[] = [];
  for (const source of sources) {
    for (const [, text] of source.matchAll(
      /["'`]([a-zA-Z0-9-]+(?:\.(?:[a-zA-Z0-9-]+|\$\{[^}]*\}))+)["'`]/g,
    )) {
      if (text === undefined) {
        continue;
      }
      if (text.includes("${")) {
        const escaped = text
          .split(/\$\{[^}]*\}/)
          .map((part) => part.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
        patterns.push(new RegExp(`^${escaped.join("[^.]+")}$`));
        continue;
      }
      exact.add(text);
    }
  }
  return { exact, patterns };
}

describe("the message keys", () => {
  it("are all looked up by an SDK package", () => {
    const { exact, patterns } = lookupsIn(sdkSources());
    const unused = Object.keys(EN_GB_CATALOGUE).filter(
      (key) =>
        !exact.has(key) && !patterns.some((pattern) => pattern.test(key)),
    );
    expect(unused).toEqual([]);
  });

  it("read a template literal as a key with a variable part", () => {
    const { exact, patterns } = lookupsIn([
      "t(`tools.draw.mode.${value}`, {}); t('app.reload', {});",
    ]);
    expect([...exact]).toEqual(["app.reload"]);
    expect(patterns.some((p) => p.test("tools.draw.mode.point"))).toBe(true);
    expect(patterns.some((p) => p.test("tools.draw.mode.a.b"))).toBe(false);
  });
});
