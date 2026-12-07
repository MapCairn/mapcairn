// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it } from "vitest";
import {
  readLockfile,
  // @ts-expect-error The scripts are dependency-free JavaScript with JSDoc types.
} from "../../../../scripts/lockfile.mjs";
import {
  withResolvedDependencies,
  writePnpmLock,
  // @ts-expect-error The scripts are dependency-free JavaScript with JSDoc types.
} from "../../../../scripts/lockfileFixture.mjs";
import {
  findReactInProductionTree,
  findReactOffenders,
  main,
  reactImportsIn,
  reactInBuiltFile,
  reactManifestEntries,
  UNREADABLE_SCRIPT,
  // @ts-expect-error The scripts are dependency-free JavaScript with JSDoc types.
} from "../../../../scripts/noReact.mjs";
import {
  SDK_PACKAGES,
  // @ts-expect-error The scripts are dependency-free JavaScript with JSDoc types.
} from "../../../../scripts/sdkPackages.mjs";

/**
 * The map, the umbrella, the adapter and the reference host carry no React,
 * and no manifest of theirs asks for it. The two checks at the end read this
 * repository and fail while React is left in them. The checks above them
 * prove the scan itself, against small fixtures.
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
    ['import react = require("react");', "react"],
    ['export type Props = import("react").HTMLAttributes<Element>;', "react"],
    ['/// <reference types="react" />\nexport {};', "react"],
    ['import("react-dom/client");', "react-dom/client"],
    ['import { Link } from "react-router";', "react-router"],
    ['import { HydratedRouter } from "react-router/dom";', "react-router/dom"],
    [
      'import { reactRouter } from "@react-router/dev/vite";',
      "@react-router/dev/vite",
    ],
    ['import react from "@vitejs/plugin-react";', "@vitejs/plugin-react"],
    [
      'import { render } from "@testing-library/react";',
      "@testing-library/react",
    ],
  ])("finds the React import in %s", (source, specifier) => {
    expect(reactImportsIn(source)).toEqual([specifier]);
  });

  it.each([
    'import { html } from "lit";',
    'import { x } from "react-aria";',
    'import { y } from "./react";',
    'import { z } from "@phosphor-icons/core";',
    'import { x } from "react-router-dom-like";',
    'import { y } from "@testing-library/dom";',
    'import { z } from "@react-router-like/dev";',
    '// import { useState } from "react";',
    'const text = "import x from \\"react\\"";',
    "const name = require(path);",
    'import node = require("node:fs");',
    'export type Tag = import("lit").TemplateResult;',
    '/// <reference types="node" />\nexport {};',
    '// /// <reference types="react" />',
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
          "react-router": "^8.0.0",
          "@react-router/dev": "^8.0.0",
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
      "devDependencies: react-router",
      "devDependencies: @react-router/dev",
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

describe("reactInBuiltFile", () => {
  it("finds an import of React in a built script, and the marks a bundled copy of React leaves", () => {
    expect(
      reactInBuiltFile('import{useState as e}from"react";export{e};'),
    ).toEqual(["react"]);
    expect(
      reactInBuiltFile('const a=Symbol.for("react.transitional.element");'),
    ).toEqual(["a bundled copy of React (react.transitional.element)"]);
    expect(
      reactInBuiltFile(
        "x.__SECRET_INTERNALS_DO_NOT_USE_OR_YOU_WILL_BE_FIRED.H=null;",
      ),
    ).toEqual(["a bundled copy of React (its internals)"]);
  });

  it("reports a script that cannot be parsed instead of throwing", () => {
    expect(reactInBuiltFile("export const = ;")).toEqual([UNREADABLE_SCRIPT]);
  });

  it("finds nothing in a script that only has the word in text or a package that is not React", () => {
    expect(
      reactInBuiltFile(
        'import{LitElement as e}from"lit";const t="reactive-element, react to it";// react',
      ),
    ).toEqual([]);
  });
});

describe("findReactInProductionTree", () => {
  /** A repository whose lockfile gives `lit` the peer `peer`, required or optional. */
  const tree = (peerMeta: object) =>
    ({
      lockfile: {
        packages: withResolvedDependencies({
          "": {},
          "packages/map": {},
          "node_modules/lit": {
            version: "3.0.0",
            peerDependencies: { react: "^19.0.0" },
            peerDependenciesMeta: peerMeta,
          },
          "node_modules/react": { version: "19.0.0" },
        }),
      },
      manifests: Object.fromEntries(
        SDK_PACKAGES.map((name: string) => [
          `packages/${name}`,
          name === "map" ? { dependencies: { lit: "^3.0.0" } } : {},
        ]),
      ),
    }) as const;

  it("names a React package that a dependency's required peer brings in", () => {
    expect(findReactInProductionTree(tree({}))).toEqual(["react"]);
  });

  it("leaves an optional peer out, as npm does not install it", () => {
    expect(
      findReactInProductionTree(tree({ react: { optional: true } })),
    ).toEqual([]);
  });
});

describe("findReactOffenders", () => {
  const made: string[] = [];

  afterEach(() => {
    for (const folder of made.splice(0)) {
      rmSync(folder, { recursive: true, force: true });
    }
  });

  /** A repository with the five SDK packages and the reference host, each with a manifest and a source file. */
  function repoWith(
    manifests: Record<string, object>,
    sources: Record<string, string>,
    lockEntries: Record<string, object> = {},
  ): string {
    const repo = mkdtempSync(path.join(tmpdir(), "no-react-"));
    made.push(repo);
    for (const name of [
      "core",
      "map",
      "theme",
      "adapter-maplibre",
      "sdk",
      "web",
    ]) {
      mkdirSync(path.join(repo, "packages", name, "src"), { recursive: true });
      mkdirSync(path.join(repo, "packages", name, "e2e"), { recursive: true });
      writeFileSync(
        path.join(repo, "packages", name, "package.json"),
        JSON.stringify(manifests[name] ?? {}),
      );
    }
    writePnpmLock(repo, {
      "": {},
      ...Object.fromEntries(
        Object.keys(manifests).map((name) => [
          `packages/${name}`,
          manifests[name],
        ]),
      ),
      ...lockEntries,
    });
    for (const [file, text] of Object.entries(sources)) {
      const full = path.join(repo, "packages", file);
      mkdirSync(path.dirname(full), { recursive: true });
      writeFileSync(full, text);
    }
    return repo;
  }

  it("reports a source file and a manifest entry, and skips test files and other packages", () => {
    const repo = repoWith(
      {
        map: { peerDependencies: { react: "^19.0.0" } },
        web: { devDependencies: { "react-router": "^8.0.0" } },
      },
      {
        "map/src/Part.tsx": 'import { useState } from "react";',
        "map/src/deep/Part.ts":
          'import { createRoot } from "react-dom/client";',
        "map/src/Part.test.tsx": 'import { render } from "react";',
        "map/e2e/fixture/main.tsx":
          'import { createRoot } from "react-dom/client";',
        "map/e2e/states.spec.ts": 'import { test } from "@playwright/test";',
        "map/e2e/fixture/dist/main.js": 'import "react";',
        "map/e2e/fixture/node_modules/x/index.js": 'import "react";',
        "map/e2e/test-results/trace.js": 'import "react";',
        "sdk/src/index.ts": 'import "react";',
        "adapter-maplibre/src/index.ts": 'import "react";',
        "core/src/index.ts": 'import { useState } from "react";',
        "web/vite.config.ts": 'import react from "@vitejs/plugin-react";',
        "web/src/entry.client.tsx":
          'import { hydrateRoot } from "react-dom/client";',
        "web/src/app/Page.test.tsx":
          'import { render } from "@testing-library/react";',
        "web/node_modules/x/index.js": 'import "react";',
        "web/.react-router/types/x.ts": 'import "react-router";',
      },
    );

    expect(findReactOffenders(repo)).toEqual({
      imports: [
        "map/src/Part.tsx: react",
        "map/src/deep/Part.ts: react-dom/client",
        "map/e2e/fixture/main.tsx: react-dom/client",
        "sdk/src/index.ts: react",
        "adapter-maplibre/src/index.ts: react",
        "web/src/entry.client.tsx: react-dom/client",
        "web/vite.config.ts: @vitejs/plugin-react",
      ],
      manifests: [
        "map: peerDependencies: react",
        "web: devDependencies: react-router",
      ],
    });
  });

  it("allows nothing: a type import of react and a development dependency on its types are reported in the umbrella too", () => {
    const repo = repoWith(
      { sdk: { devDependencies: { "@types/react": "^19.0.0" } } },
      {
        "sdk/src/browser/elementTypes.ts":
          'export type A = import("react").HTMLAttributes<Element>;',
      },
    );
    expect(findReactOffenders(repo)).toEqual({
      imports: ["sdk/src/browser/elementTypes.ts: react"],
      manifests: ["sdk: devDependencies: @types/react"],
    });
  });

  it("reports nothing for a repository with no React", () => {
    expect(findReactOffenders(repoWith({}, {}))).toEqual({
      imports: [],
      manifests: [],
    });
  });

  it("exits 0 and says so for a repository with no React, and 1 with each problem for one that has some", () => {
    const said: string[] = [];
    const failed: string[] = [];
    expect(
      main(
        repoWith({}, {}),
        (message: string) => said.push(message),
        (message: string) => failed.push(message),
      ),
    ).toBe(0);
    expect(said).toHaveLength(1);
    expect(failed).toEqual([]);

    const bad = repoWith(
      { map: { peerDependencies: { react: "^19.0.0" } } },
      { "map/src/Part.ts": 'import "react";' },
    );
    expect(
      main(
        bad,
        (message: string) => said.push(message),
        (message: string) => failed.push(message),
      ),
    ).toBe(1);
    expect(failed).toHaveLength(1);
    expect(failed[0]).toContain("map/src/Part.ts: react");
    expect(failed[0]).toContain("map: peerDependencies: react");
    expect(said).toHaveLength(1);
  });
});

describe("main and the lockfile", () => {
  it("fails when a dependency of an SDK package needs a React package, and says which", () => {
    const failed: string[] = [];
    const repo = mkdtempSync(path.join(tmpdir(), "no-react-tree-"));
    try {
      for (const name of [...SDK_PACKAGES, "web"]) {
        for (const folder of ["src", "e2e"]) {
          mkdirSync(path.join(repo, "packages", name, folder), {
            recursive: true,
          });
        }
        writeFileSync(
          path.join(repo, "packages", name, "package.json"),
          JSON.stringify(
            name === "map" ? { dependencies: { lit: "^3.0.0" } } : {},
          ),
        );
      }
      writePnpmLock(repo, {
        "": {},
        "packages/map": { dependencies: { lit: "^3.0.0" } },
        "node_modules/lit": {
          version: "3.0.0",
          peerDependencies: { react: "^19.0.0" },
        },
        "node_modules/react": { version: "19.0.0" },
      });
      expect(
        main(
          repo,
          () => undefined,
          (message: string) => failed.push(message),
        ),
      ).toBe(1);
      expect(failed.join("\n")).toContain("dependency tree: react");
    } finally {
      rmSync(repo, { recursive: true, force: true });
    }
  });
});

describe("the SDK packages and the reference host of this repository", () => {
  const offenders = findReactOffenders(REPO);

  it("reach no React package through their production dependencies or the required peers of those (a regression guard)", () => {
    const manifests = Object.fromEntries(
      SDK_PACKAGES.map((name: string) => [
        `packages/${name}`,
        JSON.parse(
          readFileSync(
            path.join(REPO, "packages", name, "package.json"),
            "utf8",
          ),
        ),
      ]),
    );
    expect(
      findReactInProductionTree({ lockfile: readLockfile(REPO), manifests }),
    ).toEqual([]);
  });

  it("have no non-test source file in map (or its browser fixture), sdk, adapter-maplibre or web that imports React or React Router", () => {
    expect(offenders.imports).toEqual([]);
  });

  it("have no manifest that lists React, its types, its test tools or its icons", () => {
    expect(offenders.manifests).toEqual([]);
  });
});
