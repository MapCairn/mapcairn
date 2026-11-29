// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const SRC = path.join(__dirname, "..");

/**
 * What the SDK's React interface provides and the host's own pages must not
 * take from `@mapcairn/map`: the providers, the parts and the hooks that read
 * what the providers hold. The host has its own (`host/`, `parts/`).
 */
const SDK_REACT_PARTS = [
  "ServicesProvider",
  "LiveRegionProvider",
  "SkipLink",
  "VisuallyHidden",
  "Button",
  "Icon",
  "useServices",
  "useOptionalServices",
  "useMessages",
  "useOptionalMessages",
  "useAnnounce",
  "useSettings",
  "usePreferences",
  "useLanguageLoad",
];

/** The host's own pages and the parts they are built from, as paths below `src`. */
function hostPageFiles(): string[] {
  const inFolder = (folder: string) =>
    readdirSync(path.join(SRC, folder))
      .filter((file) => /\.tsx?$/.test(file) && !/\.(test|css)\./.test(file))
      .map((file) => `${folder}/${file}`);
  return [
    ...inFolder("product"),
    ...inFolder("host"),
    ...readdirSync(path.join(SRC, "parts"), { recursive: true })
      .map(String)
      .filter((file) => /\.tsx?$/.test(file) && !/\.(test|css)\./.test(file))
      .map((file) => `parts/${file}`),
    "app/PrivacyPage.tsx",
    "app/ErrorPage.tsx",
    "app/MapPlaceholder.tsx",
    "app/NoScriptNotice.tsx",
    "app/DocumentLanguage.tsx",
    "app/DocumentTitle.tsx",
    "routes/app.tsx",
    "routes/map.tsx",
    "routes/privacy.tsx",
    "routes/product.tsx",
  ];
}

/** The names a file imports from `@mapcairn/map`, aliases undone. */
function importedFromMap(source: string): string[] {
  return [
    ...source.matchAll(
      /import\s+(?:type\s+)?\{([^}]*)\}\s*from\s*["']@mapcairn\/map["']/g,
    ),
  ].flatMap(([, clause = ""]) =>
    clause
      .split(",")
      .map((name) => name.trim().replace(/^type\s+/, ""))
      .map((name) => name.split(/\s+/)[0] ?? "")
      .filter((name) => name !== ""),
  );
}

describe("the host's own pages", () => {
  it("read no provider, part or hook of the SDK's React interface", () => {
    const taken = hostPageFiles().flatMap((file) =>
      importedFromMap(readFileSync(path.join(SRC, file), "utf8"))
        .filter((name) => SDK_REACT_PARTS.includes(name))
        .map((name) => `${file} imports ${name}`),
    );
    expect(taken).toEqual([]);
  });

  it("are all found, so the check above reads something", () => {
    const files = hostPageFiles();
    for (const expected of [
      "product/ProductPage.tsx",
      "product/CopyCodeButton.tsx",
      "product/InstallBlock.tsx",
      "parts/Icon/Icon.tsx",
      "host/HostProvider.tsx",
      "app/ErrorPage.tsx",
    ]) {
      expect(files).toContain(expected);
    }
  });
});

describe("importedFromMap", () => {
  it("reads plain, aliased and type imports", () => {
    const source = `import { type A, B as C, D } from "@mapcairn/map";\nimport type { E } from '@mapcairn/map';\nimport { F } from "@mapcairn/core";`;
    expect(importedFromMap(source)).toEqual(["A", "B", "D", "E"]);
  });

  it("reads an import that runs over several lines", () => {
    expect(
      importedFromMap(
        `import {\n  SkipLink,\n  Icon,\n} from "@mapcairn/map";`,
      ),
    ).toEqual(["SkipLink", "Icon"]);
  });
});
