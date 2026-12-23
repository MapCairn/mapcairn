// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { beforeAll, describe, expect, it } from "vitest";
import {
  assertBuilt,
  // @ts-expect-error The scripts are dependency-free JavaScript with JSDoc types.
} from "../../../../scripts/buildSdk.mjs";

/**
 * What a framework's templates make of `<mapcairn-map>` once a project adds
 * the declaration the guide shows. Each declaration is a file under
 * `examples/typings/<framework>`; the guide quotes that file, so what these
 * tests compile is what a reader copies. Each folder has a `valid` file that
 * must compile, reading the `detail` of every event, and an `invalid` file with
 * one mistake for each thing a declaration must refuse: a misspelled property, a
 * wrong value for `theme`, `zoom`, `services` and `about`, and a misspelled field
 * or event name where the framework types them. Each mistake is pinned to its
 * message, so a declaration that widens a type to `any` fails here. TypeScript
 * does not check a hyphenated JSX attribute that a declaration lacks, so a
 * misspelled event name is refused only where the framework types events as call
 * arguments (Vue) or as object keys (Svelte). The framework's own type
 * packages are development dependencies of that example only. `npm test` and
 * `pnpm run test:coverage` build the SDK first, and `assertBuilt` stops this
 * file when the build is missing.
 */

const REPO = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../../..",
);
const TYPINGS = path.join(REPO, "examples", "typings");
const TSC = path.join(REPO, "node_modules", "typescript", "lib", "tsc.js");

/** Each case starts `tsc` over a framework's declarations, which is slow on a loaded machine. */
const TSC_TIMEOUT_MS = 60_000;

/** What every framework must refuse, as `tsc` words it. */
const COMMON = [
  "'zomm' does not exist",
  `Type '"blue"' is not assignable to type 'ThemeChoice | undefined'`,
  "Type 'true' is not assignable to type 'string | number | undefined'",
];

/** What a framework that passes objects to the element must also refuse. */
const OBJECTS = [
  "Type 'number' is not assignable to type 'Services'",
  "Type 'string' is not assignable to type 'MapCairnAbout'",
];

/** A misspelled field of an event's `detail`. */
const EVENT_FIELD = ["Property 'nope' does not exist on type 'LatLng'"];

interface Framework {
  readonly folder: string;
  /** The extension of the `valid` and `invalid` files. */
  readonly extension: "ts" | "tsx";
  /** What `invalid` must be told off for, as `tsc` words it. */
  readonly refuses: readonly string[];
}

const FRAMEWORKS: readonly Framework[] = [
  {
    folder: "react",
    extension: "tsx",
    refuses: [...COMMON, ...OBJECTS, ...EVENT_FIELD],
  },
  {
    folder: "preact",
    extension: "tsx",
    refuses: [...COMMON, ...OBJECTS, ...EVENT_FIELD],
  },
  {
    folder: "solid",
    extension: "tsx",
    refuses: [...COMMON, ...OBJECTS, ...EVENT_FIELD],
  },
  {
    folder: "vue",
    extension: "ts",
    refuses: [
      ...COMMON,
      ...OBJECTS,
      `Argument of type '"mapcairn-clik"' is not assignable to parameter of type 'keyof MapCairnMapEventMap'`,
      "Argument of type 'number' is not assignable to parameter of type 'CustomEvent<LatLng>'",
      "parameter of type 'CustomEvent<MapCairnError | MapEngineError>'",
    ],
  },
  {
    folder: "svelte",
    extension: "ts",
    refuses: [
      ...COMMON,
      ...OBJECTS,
      ...EVENT_FIELD,
      `'"on:mapcairn-clik"' does not exist`,
    ],
  },
  { folder: "astro", extension: "ts", refuses: COMMON },
  { folder: "qwik", extension: "tsx", refuses: [...COMMON, ...EVENT_FIELD] },
];

beforeAll(() => {
  assertBuilt("sdk");
});

/** What `tsc` prints for a project, one line each: nothing when it compiles, and an error's detail lines with it. */
function diagnosticsOf(project: string): string[] {
  const result = spawnSync(
    process.execPath,
    [TSC, "-p", project, "--pretty", "false"],
    { encoding: "utf8", cwd: path.dirname(project) },
  );
  return `${result.stdout}${result.stderr}`
    .split("\n")
    .filter((line) => line.trim() !== "");
}

/**
 * The errors for a folder's `invalid` file, in place of its `valid` one. The
 * project is written to a folder of its own under the system's temporary
 * folder, with absolute paths, so a killed run leaves nothing in the repository.
 */
function invalidDiagnostics({ folder, extension }: Framework): string[] {
  const dir = path.join(TYPINGS, folder);
  const { include } = JSON.parse(
    readFileSync(path.join(dir, "tsconfig.json"), "utf8"),
  ) as { include: string[] };
  const scratch = mkdtempSync(path.join(tmpdir(), "mapcairn-typings-"));
  const project = path.join(scratch, "tsconfig.json");
  writeFileSync(
    project,
    JSON.stringify({
      extends: path.join(dir, "tsconfig.json"),
      include: include.map((entry) =>
        path.resolve(
          dir,
          entry === `valid.${extension}` ? `invalid.${extension}` : entry,
        ),
      ),
    }),
  );
  try {
    return diagnosticsOf(project);
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
}

describe("the swap the guide gives a page on the browser route", () => {
  it("compiles the React declaration with the browser element and its props type argument", {
    timeout: TSC_TIMEOUT_MS,
  }, () => {
    const dir = path.join(TYPINGS, "react");
    const [, body = ""] = readFileSync(
      path.join(dir, "mapcairn-map.d.ts"),
      "utf8",
    ).split('} from "@mapcairn/sdk";\n');
    // In a folder of the example, named by `.tmp-*` in `.gitignore`, so `react` and the SDK resolve.
    const scratch = mkdtempSync(path.join(TYPINGS, ".tmp-browser-swap-"));
    try {
      writeFileSync(
        path.join(scratch, "mapcairn-map.d.ts"),
        `import type { MapCairnMapProps } from "@mapcairn/sdk";
import type { MapCairnMapElement, MapCairnMapEventMap } from "@mapcairn/sdk/browser";
${body.replaceAll("MapCairnMapProps", "MapCairnMapProps<MapCairnMapElement>")}`,
      );
      writeFileSync(
        path.join(scratch, "tsconfig.json"),
        JSON.stringify({
          extends: path.join(dir, "tsconfig.json"),
          include: [
            path.join(scratch, "mapcairn-map.d.ts"),
            path.join(dir, "valid.tsx"),
          ],
        }),
      );
      expect(diagnosticsOf(path.join(scratch, "tsconfig.json"))).toEqual([]);
    } finally {
      rmSync(scratch, { recursive: true, force: true });
    }
  });
});

describe.each(FRAMEWORKS)("the $folder declaration", (framework) => {
  it("accepts a valid use", { timeout: TSC_TIMEOUT_MS }, () => {
    expect(
      diagnosticsOf(path.join(TYPINGS, framework.folder, "tsconfig.json")),
    ).toEqual([]);
  });

  it("refuses each mistake, with the message that names it", {
    timeout: TSC_TIMEOUT_MS,
  }, () => {
    const problems = invalidDiagnostics(framework).join("\n");
    for (const message of framework.refuses) {
      expect(problems).toContain(message);
    }
  });
});
