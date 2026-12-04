// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it } from "vitest";
import {
  findReactOffenders,
  reactImportsIn,
  reactManifestEntries,
  // @ts-expect-error The scripts are dependency-free JavaScript with JSDoc types.
} from "../../../../scripts/noReact.mjs";

/**
 * Plan 0019, step 18: the map, the umbrella and the adapter carry no React, and
 * no SDK manifest asks for it. The two checks at the end read this repository
 * and fail while React is left in them; they are the list the removal works
 * through. The checks above them prove the scan itself, against small
 * fixtures.
 */

const REPO = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../../..",
);

describe("reactImportsIn", () => {
  it.each([
    ['import { useState } from "react";', "react"],
    ['import type { ReactNode } from "react";', "react"],
    ['import { createRoot } from "react-dom/client";', "react-dom/client"],
    ['import { Icon } from "@phosphor-icons/react";', "@phosphor-icons/react"],
    [
      'import { X } from "@phosphor-icons/react/dist/ssr";',
      "@phosphor-icons/react/dist/ssr",
    ],
    ['export { useState } from "react";', "react"],
    ['export * from "react";', "react"],
    ['const react = await import("react");', "react"],
    ['const react = require("react");', "react"],
  ])("finds the React import in %s", (source, specifier) => {
    expect(reactImportsIn(source)).toEqual([specifier]);
  });

  it.each([
    'import { html } from "lit";',
    'import { x } from "react-aria";',
    'import { y } from "./react";',
    'import { z } from "@phosphor-icons/core";',
    '// import { useState } from "react";',
    'const text = "import x from \\"react\\"";',
    "const name = require(path);",
  ])("finds nothing in %s", (source) => {
    expect(reactImportsIn(source)).toEqual([]);
  });

  it("reads a file with JSX", () => {
    expect(
      reactImportsIn(
        'import { useId } from "react";\nexport const A = () => <p id={useId()} />;',
      ),
    ).toEqual(["react"]);
  });
});

describe("reactManifestEntries", () => {
  it("names each React-only package and the field that holds it", () => {
    expect(
      reactManifestEntries({
        dependencies: { "@phosphor-icons/react": "^2.1.10", lit: "^3.3.3" },
        peerDependencies: { react: "^19.0.0", "react-dom": "^19.0.0" },
        peerDependenciesMeta: { react: { optional: true } },
        optionalDependencies: { "@types/react": "^19.0.0" },
        devDependencies: {
          "@testing-library/react": "^16.0.0",
          "@vitejs/plugin-react": "^6.0.0",
          "@types/react-dom": "^19.0.0",
          vitest: "^5.0.0",
        },
      }),
    ).toEqual([
      "dependencies: @phosphor-icons/react",
      "peerDependencies: react",
      "peerDependencies: react-dom",
      "peerDependenciesMeta: react",
      "optionalDependencies: @types/react",
      "devDependencies: @testing-library/react",
      "devDependencies: @vitejs/plugin-react",
      "devDependencies: @types/react-dom",
    ]);
  });

  it("finds nothing in a manifest without React, and in one with no fields", () => {
    expect(
      reactManifestEntries({
        dependencies: { lit: "^3.3.3", "@phosphor-icons/core": "^2.1.1" },
      }),
    ).toEqual([]);
    expect(reactManifestEntries({ name: "x" })).toEqual([]);
  });
});

describe("findReactOffenders", () => {
  const made: string[] = [];

  afterEach(() => {
    for (const folder of made.splice(0)) {
      rmSync(folder, { recursive: true, force: true });
    }
  });

  /** A repository with the five SDK packages, each with a manifest and a source file. */
  function repoWith(
    manifests: Record<string, object>,
    sources: Record<string, string>,
  ): string {
    const repo = mkdtempSync(path.join(tmpdir(), "no-react-"));
    made.push(repo);
    for (const name of ["core", "map", "theme", "adapter-maplibre", "sdk"]) {
      mkdirSync(path.join(repo, "packages", name, "src"), { recursive: true });
      mkdirSync(path.join(repo, "packages", name, "e2e"), { recursive: true });
      writeFileSync(
        path.join(repo, "packages", name, "package.json"),
        JSON.stringify(manifests[name] ?? {}),
      );
    }
    for (const [file, text] of Object.entries(sources)) {
      const full = path.join(repo, "packages", file);
      mkdirSync(path.dirname(full), { recursive: true });
      writeFileSync(full, text);
    }
    return repo;
  }

  it("reports a source file and a manifest entry, and skips test files and other packages", () => {
    const repo = repoWith(
      { map: { peerDependencies: { react: "^19.0.0" } } },
      {
        "map/src/Part.tsx": 'import { useState } from "react";',
        "map/src/deep/Part.ts":
          'import { createRoot } from "react-dom/client";',
        "map/src/Part.test.tsx": 'import { render } from "react";',
        "map/e2e/fixture/main.tsx":
          'import { createRoot } from "react-dom/client";',
        "map/e2e/states.spec.ts": 'import { test } from "@playwright/test";',
        "map/e2e/fixture/dist/main.js": 'import "react";',
        "sdk/src/index.ts": "export const x = 1;",
        "core/src/index.ts": 'import { useState } from "react";',
      },
    );

    expect(findReactOffenders(repo)).toEqual({
      imports: [
        "map/src/Part.tsx: react",
        "map/src/deep/Part.ts: react-dom/client",
        "map/e2e/fixture/main.tsx: react-dom/client",
      ],
      manifests: ["map: peerDependencies: react"],
    });
  });

  it("allows the umbrella one development dependency, @types/react, for its JSX typings, and nothing else", () => {
    const types = { "@types/react": "^19.0.0" };
    const repo = repoWith(
      {
        sdk: { devDependencies: { ...types, react: "^19.0.0" } },
        map: { devDependencies: types },
        adapter: {},
      },
      {},
    );
    expect(findReactOffenders(repo).manifests).toEqual([
      "map: devDependencies: @types/react",
      "sdk: devDependencies: react",
    ]);
    expect(
      findReactOffenders(repoWith({ sdk: { dependencies: types } }, {}))
        .manifests,
    ).toEqual(["sdk: dependencies: @types/react"]);
  });

  it("reports nothing for a repository with no React", () => {
    expect(findReactOffenders(repoWith({}, {}))).toEqual({
      imports: [],
      manifests: [],
    });
  });
});

describe("the SDK packages of this repository", () => {
  const offenders = findReactOffenders(REPO);

  it("have no non-test source file in map (or its browser fixture), sdk or adapter-maplibre that imports React", () => {
    expect(offenders.imports).toEqual([]);
  });

  it("have no manifest that lists React, its types, its test tools or its icons", () => {
    expect(offenders.manifests).toEqual([]);
  });
});
