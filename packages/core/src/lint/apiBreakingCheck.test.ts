// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  breakingApiChanges,
  escapeAnnotation,
  isMarkedBreaking,
  readReports,
  releasedReports,
  runApiBreakingCheck,
  runFromEnvironment,
  SEVERITY,
  // @ts-expect-error The scripts are dependency-free JavaScript with JSDoc types.
} from "../../../../scripts/apiBreakingCheck.mjs";

const REPO = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../../..",
);

interface Source {
  list: (folder: string) => string[];
  read: (file: string) => string | null;
  packages: () => string[];
}

/** A report source holding the given files, keyed by repository path. */
function sourceOf(files: Record<string, string>): Source {
  return {
    packages: () => [
      ...new Set(Object.keys(files).map((file) => file.split("/")[1] ?? file)),
    ],
    list: (folder) =>
      Object.keys(files)
        .filter((file) => file.startsWith(`${folder}/`))
        .map((file) => file.slice(folder.length + 1)),
    read: (file) => files[file] ?? null,
  };
}

function report(...blocks: string[]): string {
  return [
    '## API Report File for "@mapcairn/example"',
    "",
    "```ts",
    "",
    blocks.join("\n\n"),
    "",
    "```",
    "",
  ].join("\n");
}

/**
 * Trimmed copies of the two reports from the pull request that removed
 * `dataCost` from `LayerDefinitionBase` and 11 members from the `MessageKey`
 * union, which API Extractor prints on one line. The member list is cut to a
 * few hundred names, and the 11 removed ones sit among them as they did.
 */
const REMOVED_KEYS = [
  "layer.earth-at-night.dataCost",
  "layer.earthquakes.dataCost",
  "layer.fire-hotspots-viirs.dataCost",
  "layer.fire-hotspots.dataCost",
  "layer.imagery.dataCost",
  "layer.population.dataCost",
  "layer.rainfall-half-hourly.dataCost",
  "layer.rainfall.dataCost",
  "layer.sea-temperature-anomaly.dataCost",
  "layer.world-countries.dataCost",
  "layer.gdacs.dataCost",
];

function messageKeyBlock(withRemoved: boolean): string {
  const kept = Array.from({ length: 300 }, (_, index) => `app.key${index}`);
  const keys = withRemoved
    ? [...kept.slice(0, 150), ...REMOVED_KEYS, ...kept.slice(150)]
    : kept;
  return `// @public\nexport type MessageKey = ${keys.map((key) => `"${key}"`).join(" | ")};`;
}

function layerBaseBlock(withDataCost: boolean): string {
  const cost = withDataCost ? "    readonly dataCost: DefinitionText;\n" : "";
  return `// @public\nexport interface LayerDefinitionBase {\n    readonly attribution: readonly LayerAttribution[];\n${cost}    readonly description: DefinitionText;\n}`;
}

const CORE = "packages/core/api/index.api.md";

const REMOVAL_BEFORE = sourceOf({
  [CORE]: report(layerBaseBlock(true), messageKeyBlock(true)),
});
const REMOVAL_AFTER = sourceOf({
  [CORE]: report(layerBaseBlock(false), messageKeyBlock(false)),
});

/** The theme report before and after the pull request that added `syntaxPalette`. */
const THEME = "packages/theme/api/index.api.md";
const NAMESPACE_BEFORE = `// @public\nexport namespace tokenValues {\n    export {\n        accent,\n        dataMarker,\n        representativeBackdrops\n    }\n}`;
const NAMESPACE_AFTER = `// @public\nexport namespace tokenValues {\n    export {\n        accent,\n        dataMarker,\n        SyntaxRoles,\n        syntaxPalette,\n        representativeBackdrops\n    }\n}`;
const ADDITIVE_BEFORE = sourceOf({ [THEME]: report(NAMESPACE_BEFORE) });
const ADDITIVE_AFTER = sourceOf({ [THEME]: report(NAMESPACE_AFTER) });

describe("breakingApiChanges", () => {
  it("names a member removed from one very long union line, and the interface member that went with it", () => {
    const names = breakingApiChanges(REMOVAL_BEFORE, REMOVAL_AFTER).map(
      (change: { name: string; kind: string }) =>
        `${change.name}:${change.kind}`,
    );
    expect(names).toEqual([
      "LayerDefinitionBase:changed",
      "MessageKey:union-member-removed",
    ]);
  });

  it("counts every one of the 11 removed members", () => {
    const [, union] = breakingApiChanges(REMOVAL_BEFORE, REMOVAL_AFTER);
    expect(union.detail).toContain("lost 11 members");
  });

  it("finds nothing in an additive change", () => {
    expect(breakingApiChanges(ADDITIVE_BEFORE, ADDITIVE_AFTER)).toEqual([]);
  });

  it("finds nothing when no report changed", () => {
    expect(breakingApiChanges(REMOVAL_BEFORE, REMOVAL_BEFORE)).toEqual([]);
  });
});

describe("an entry point the last release does not have", () => {
  const RELEASED_WITHOUT_IT = sourceOf({});
  const RELEASED_WITH_IT = sourceOf({ [CORE]: "released" });

  it("cannot break anyone, so its likely-breaking change is left out", () => {
    expect(
      breakingApiChanges(REMOVAL_BEFORE, REMOVAL_AFTER, RELEASED_WITHOUT_IT),
    ).toEqual([]);
  });

  it("still counts when the last release has the entry point", () => {
    expect(
      breakingApiChanges(REMOVAL_BEFORE, REMOVAL_AFTER, RELEASED_WITH_IT)
        .length,
    ).toBeGreaterThan(0);
  });

  it("excludes only the entry point the release lacks, when released and unreleased ones change together", () => {
    const SDK_BROWSER = "packages/sdk/api/browser.api.md";
    const body = (cost: boolean) =>
      report(layerBaseBlock(cost), messageKeyBlock(cost));
    const before = sourceOf({ [CORE]: body(true), [SDK_BROWSER]: body(true) });
    const after = sourceOf({ [CORE]: body(false), [SDK_BROWSER]: body(false) });
    const entries = breakingApiChanges(before, after, RELEASED_WITH_IT).map(
      (change: { package: string; entry: string }) =>
        `${change.package}:${change.entry}`,
    );
    expect(entries.length).toBeGreaterThan(0);
    expect(new Set(entries)).toEqual(new Set(["@mapcairn/core:index"]));
  });

  it("still counts a released entry point that the pull request removes", () => {
    const changes = breakingApiChanges(
      REMOVAL_BEFORE,
      sourceOf({}),
      RELEASED_WITH_IT,
    );
    expect(changes.length).toBeGreaterThan(0);
  });

  it("counts everything when there is no release to compare with", () => {
    expect(
      breakingApiChanges(REMOVAL_BEFORE, REMOVAL_AFTER, null).length,
    ).toBeGreaterThan(0);
  });

  it("lets an unmarked pull request pass", () => {
    const code = runApiBreakingCheck({
      author: "someone",
      labels: [],
      title: "feat(sdk): add an event",
      body: "",
      before: REMOVAL_BEFORE,
      after: REMOVAL_AFTER,
      released: RELEASED_WITHOUT_IT,
      log: () => undefined,
      summarise: () => undefined,
    });
    expect(code).toBe(0);
  });
});

describe("a package the last release had and the pull request removes", () => {
  const LEGACY = "packages/legacy/api/index.api.md";
  const SDK_LEGACY = "packages/sdk/api/legacy.api.md";
  const gone = "// @public\nexport function gone(): void;";
  const star = '// @public\nexport * from "@mapcairn/legacy";';
  const released = sourceOf({
    [CORE]: report(layerBaseBlock(true)),
    [LEGACY]: report(gone),
    [SDK_LEGACY]: report(star),
  });
  const before = released;
  const after = sourceOf({
    [CORE]: report(layerBaseBlock(true)),
    [SDK_LEGACY]: report(star),
  });
  const named = (changes: Array<{ package: string; name: string }>) =>
    changes.map((change) => `${change.package}:${change.name}`);

  it("counts its removed names, although it is no longer in the release list", () => {
    expect(named(breakingApiChanges(before, after, released))).toContain(
      "@mapcairn/legacy:gone",
    );
  });

  it("still tells a change to a name no release gave hosts when the star export of the removed package is read", () => {
    const unreleasedBefore = sourceOf({
      [CORE]: report(
        layerBaseBlock(true),
        "// @public\nexport interface Draft {\n    readonly a: string;\n}",
      ),
      [LEGACY]: report(gone),
      [SDK_LEGACY]: report(star),
    });
    const unreleasedAfter = sourceOf({
      [CORE]: report(
        layerBaseBlock(true),
        "// @public\nexport interface Draft {\n}",
      ),
      [SDK_LEGACY]: report(star),
    });
    expect(
      named(breakingApiChanges(unreleasedBefore, unreleasedAfter, released)),
    ).toEqual(["@mapcairn/legacy:gone"]);
  });

  it("fails an unmarked pull request and passes one marked as breaking", () => {
    const run = (title: string) =>
      runApiBreakingCheck({
        author: "someone",
        labels: [],
        title,
        body: "",
        before,
        after,
        released,
        log: () => undefined,
        summarise: () => undefined,
      });
    expect(run("refactor: remove the legacy package")).toBe(1);
    expect(run("refactor!: remove the legacy package")).toBe(0);
  });
});

describe("a name that gains @internal after the last release", () => {
  const MAP = "packages/map/api/index.api.md";

  /** An interface block, tagged @internal or left public. */
  function block(name: string, internal = false, member = "a"): string {
    const tag = internal ? "// @internal" : "// @public";
    return `${tag}\nexport interface ${name} {\n    readonly ${member}?: string;\n}`;
  }

  /** One declaration exported under each of the given names. */
  function aliasBlock(aliases: string[], internal = false): string {
    const tag = internal ? "// @internal" : "// @public";
    const exports = aliases.map((alias) => `export { shared_2 as ${alias} }`);
    return [tag, "const shared_2: string;", ...exports].join("\n");
  }

  function mapSource(...blocks: string[]): Source {
    return sourceOf({ [MAP]: report(...blocks) });
  }

  function names(before: Source, after: Source, released: Source | null) {
    return breakingApiChanges(before, after, released).map(
      (change: { name: string; kind: string }) =>
        `${change.name}:${change.kind}`,
    );
  }

  const RELEASED = mapSource(block("Released"));

  it("is left out when no released report exports the name", () => {
    expect(
      names(
        mapSource(block("Released"), block("MapDefaults")),
        mapSource(block("Released"), block("MapDefaults", true)),
        RELEASED,
      ),
    ).toEqual([]);
  });

  it("lets an unmarked pull request pass", () => {
    const code = runApiBreakingCheck({
      author: "someone",
      labels: [],
      title: "refactor(map): tag the element defaults",
      body: "",
      before: mapSource(block("MapDefaults")),
      after: mapSource(block("MapDefaults", true)),
      released: RELEASED,
      log: () => undefined,
      summarise: () => undefined,
    });
    expect(code).toBe(0);
  });

  it("reports only the released name when a released and an unreleased one are tagged together", () => {
    expect(
      names(
        mapSource(block("Released"), block("MapDefaults")),
        mapSource(block("Released", true), block("MapDefaults", true)),
        RELEASED,
      ),
    ).toEqual(["Released:gained-internal"]);
  });

  /** The names reported when `MapDefaults` is tagged against a release. */
  function taggedAgainst(released: Source): string[] {
    return names(
      mapSource(block("MapDefaults")),
      mapSource(block("MapDefaults", true)),
      released,
    );
  }

  it("counts a name another package's released report exports, since the umbrella re-exports it", () => {
    const released = sourceOf({
      [MAP]: report(block("Released")),
      [CORE]: report(block("MapDefaults")),
    });
    expect(taggedAgainst(released)).toEqual(["MapDefaults:gained-internal"]);
  });

  it("counts the name when another package's listed released report cannot be read", () => {
    const listed = sourceOf({
      [MAP]: report(block("Released")),
      [CORE]: report(block("Other")),
    });
    const released: Source = {
      list: listed.list,
      read: (file) => (file === CORE ? null : listed.read(file)),
    };
    expect(taggedAgainst(released)).toEqual(["MapDefaults:gained-internal"]);
  });

  it.each([
    ["is empty", ""],
    ["has no ts fence", "## API Report File"],
    ["is cut off before its closing fence", "```ts\n\nexport const a: 1;\n"],
  ])("counts the name when a released report %s", (_, text) => {
    const released = sourceOf({
      [MAP]: report(block("Released")),
      [CORE]: text,
    });
    expect(taggedAgainst(released)).toEqual(["MapDefaults:gained-internal"]);
  });

  it("is left out when a released report is whole but exports no names", () => {
    const released = sourceOf({
      [MAP]: report(block("Released")),
      [CORE]: report('export * from "@mapcairn/core";'),
    });
    expect(taggedAgainst(released)).toEqual([]);
  });

  it.each([
    [
      "alias",
      aliasBlock(["added", "released"]),
      aliasBlock(["added"], true),
      aliasBlock(["released"]),
    ],
    [
      "declared name",
      "// @public\nexport const released: string;\nexport { released as added }",
      "// @internal\nconst released_2: string;\nexport { released_2 as added }",
      "// @public\nexport const released: string;",
    ],
  ])(
    "counts a released %s that the same change drops from the block",
    (_, before, after, released) => {
      expect(
        names(mapSource(before), mapSource(after), mapSource(released)),
      ).toEqual(["added:gained-internal"]);
    },
  );

  /** A source whose reports can be read once and not again. */
  function readableOnce(source: Source): Source {
    const seen = new Set<string>();
    return {
      list: source.list,
      read: (file) => {
        if (seen.has(file)) {
          return null;
        }
        seen.add(file);
        return source.read(file);
      },
    };
  }

  it.each(["before", "after"])(
    "counts the name when its %s entry cannot be found again",
    (side) => {
      const before = mapSource(block("MapDefaults"));
      const after = mapSource(block("MapDefaults", true));
      expect(
        names(
          side === "before" ? readableOnce(before) : before,
          side === "after" ? readableOnce(after) : after,
          RELEASED,
        ),
      ).toEqual(["MapDefaults:gained-internal"]);
    },
  );

  it("is left out when the released report only mentions the name in another declaration", () => {
    const released = mapSource(block("Released", false, "MapDefaults"));
    expect(
      names(
        mapSource(block("MapDefaults")),
        mapSource(block("MapDefaults", true)),
        released,
      ),
    ).toEqual([]);
  });

  it("counts a name the release exported through an alias", () => {
    expect(
      names(
        mapSource(block("blur")),
        mapSource(block("blur", true)),
        mapSource(aliasBlock(["blur"])),
      ),
    ).toEqual(["blur:gained-internal"]);
  });

  it("counts a declaration the release exported under a later alias of the same block", () => {
    expect(
      names(
        mapSource(aliasBlock(["added", "released"])),
        mapSource(aliasBlock(["added", "released"], true)),
        mapSource(aliasBlock(["released"])),
      ),
    ).toEqual(["added:gained-internal"]);
  });

  it("counts a declared name the release exported, when its block later gained an alias", () => {
    const withAlias = (internal: boolean) =>
      `// ${internal ? "@internal" : "@public"}\nexport const declared: string;\nexport { declared as added }`;
    expect(
      names(
        mapSource(withAlias(false)),
        mapSource(withAlias(true)),
        mapSource("// @public\nexport const declared: string;"),
      ),
    ).toEqual(["added:gained-internal"]);
  });

  it("counts a name that is a later alias in the released block", () => {
    expect(
      names(
        mapSource(block("later")),
        mapSource(block("later", true)),
        mapSource(aliasBlock(["first", "later"])),
      ),
    ).toEqual(["later:gained-internal"]);
  });

  it("counts a name the release re-exported from another package", () => {
    expect(
      names(
        mapSource(block("ScaleBar")),
        mapSource(block("ScaleBar", true)),
        mapSource("export { ScaleBar }"),
      ),
    ).toEqual(["ScaleBar:gained-internal"]);
  });

  it("counts the name when a listed released report cannot be read", () => {
    const unreadable: Source = { list: RELEASED.list, read: () => null };
    expect(
      names(
        mapSource(block("MapDefaults")),
        mapSource(block("MapDefaults", true)),
        unreadable,
      ),
    ).toEqual(["MapDefaults:gained-internal"]);
  });

  it("counts it when there is no release to compare with", () => {
    expect(
      names(
        mapSource(block("MapDefaults")),
        mapSource(block("MapDefaults", true)),
        null,
      ),
    ).toEqual(["MapDefaults:gained-internal"]);
  });

  it("leaves out any other change to a name the release lacks too", () => {
    expect(
      names(
        mapSource(block("Changed", false, "a"), block("Removed")),
        mapSource(block("Changed", false, "b")),
        RELEASED,
      ),
    ).toEqual([]);
  });
});

describe("a likely breaking change of any kind", () => {
  const MAP = "packages/map/api/index.api.md";
  const SDK = "packages/sdk/api/index.api.md";

  function mapSource(...blocks: string[]): Source {
    return sourceOf({ [MAP]: report(...blocks) });
  }

  function names(before: Source, after: Source, released: Source | null) {
    return breakingApiChanges(before, after, released).map(
      (change: { name: string; kind: string }) =>
        `${change.name}:${change.kind}`,
    );
  }

  /** A source whose reports can be read once and not again. */
  function readableOnce(source: Source): Source {
    const seen = new Set<string>();
    return {
      list: source.list,
      read: (file) => {
        if (seen.has(file)) {
          return null;
        }
        seen.add(file);
        return source.read(file);
      },
    };
  }

  const object = (name: string, ...members: string[]) =>
    `// @public\nexport interface ${name} {\n${members
      .map((member) => `    ${member};`)
      .join("\n")}\n}`;
  const union = (name: string, ...members: string[]) =>
    `// @public\nexport type ${name} = ${members
      .map((member) => `"${member}"`)
      .join(" | ")};`;
  const enumeration = (name: string, ...members: string[]) =>
    `// @public (undocumented)\nexport enum ${name} {\n${members
      .map((member, index) => `    ${member} = ${index}`)
      .join(",\n")}\n}`;

  const OTHER = object("Other", "readonly a?: string");

  /** Each kind: the declaration `name` before and after, null once it is gone. */
  const KINDS: [string, (name: string) => [string, string | null]][] = [
    [
      "union-member-added",
      (name) => [union(name, "a", "b"), union(name, "a", "b", "c")],
    ],
    [
      "union-member-removed",
      (name) => [union(name, "a", "b", "c"), union(name, "a", "b")],
    ],
    [
      "enum-member-added",
      (name) => [enumeration(name, "A"), enumeration(name, "A", "B")],
    ],
    [
      "required-member-added",
      (name) => [
        object(name, "readonly a?: string"),
        object(name, "readonly a?: string", "readonly b: string"),
      ],
    ],
    [
      "changed",
      (name) => [
        object(name, "readonly a?: string"),
        object(name, "readonly b?: string"),
      ],
    ],
    ["removed", (name) => [object(name, "readonly a?: string"), null]],
    [
      "gained-internal",
      (name) => [
        object(name, "readonly a?: string"),
        object(name, "readonly a?: string").replace("@public", "@internal"),
      ],
    ],
  ];

  describe.each(KINDS)("%s", (kind, change) => {
    const [old, next] = change("Changing");
    const base = () => mapSource(OTHER, old);
    const head = () => mapSource(OTHER, ...(next === null ? [] : [next]));
    const RELEASED_WITHOUT_IT = mapSource(OTHER);
    const found = [`Changing:${kind}`];

    it("is left out when the declaration was never released", () => {
      expect(names(base(), head(), RELEASED_WITHOUT_IT)).toEqual([]);
    });

    it("counts when the release has the declaration", () => {
      expect(names(base(), head(), mapSource(OTHER, old))).toEqual(found);
    });

    it("counts when another package's release has the name", () => {
      const released = sourceOf({
        [MAP]: report(OTHER),
        [CORE]: report(old),
      });
      expect(names(base(), head(), released)).toEqual(found);
    });

    it("counts without a release to compare with", () => {
      expect(names(base(), head(), null)).toEqual(found);
    });

    it("counts when a released report is not whole", () => {
      const released = sourceOf({
        [MAP]: report(OTHER),
        [CORE]: "```ts\n\nexport const a: 1;\n",
      });
      expect(names(base(), head(), released)).toEqual(found);
    });

    it("counts when its declaration before cannot be found", () => {
      expect(names(readableOnce(base()), head(), RELEASED_WITHOUT_IT)).toEqual(
        found,
      );
    });

    it.runIf(next !== null)(
      "counts when its declaration after cannot be found",
      () => {
        expect(
          names(base(), readableOnce(head()), RELEASED_WITHOUT_IT),
        ).toEqual(found);
      },
    );
  });

  it("lets an unmarked pull request widen a union that was never released", () => {
    const code = runApiBreakingCheck({
      author: "someone",
      labels: [],
      title: "feat(map): add draw to the element",
      body: "",
      before: mapSource(union("MapTool", "pin", "measure")),
      after: mapSource(union("MapTool", "pin", "measure", "draw")),
      released: mapSource(OTHER),
      log: () => undefined,
      summarise: () => undefined,
    });
    expect(code).toBe(0);
  });

  it("counts the removal of a released name that is renamed", () => {
    expect(
      names(
        mapSource(object("Old", "readonly a?: string")),
        mapSource(object("New", "readonly a?: string")),
        mapSource(object("Old", "readonly a?: string")),
      ),
    ).toEqual(["Old:removed"]);
  });

  it("leaves out a rename of a name that was never released", () => {
    expect(
      names(
        mapSource(object("Old", "readonly a?: string")),
        mapSource(object("New", "readonly a?: string")),
        mapSource(OTHER),
      ),
    ).toEqual([]);
  });

  it("counts a released declaration that moves to another package", () => {
    const moved = object("Moved", "readonly a?: string");
    const before = sourceOf({ [CORE]: report(moved), [MAP]: report(OTHER) });
    const after = sourceOf({
      [CORE]: report(OTHER),
      [MAP]: report(OTHER, moved),
    });
    expect(names(before, after, before)).toEqual(["Moved:removed"]);
  });

  it("counts a removed block that a later alias released", () => {
    const aliases = [
      "// @public",
      "const shared_2: string;",
      "export { shared_2 as added }",
      "export { shared_2 as released }",
    ].join("\n");
    const released = mapSource(
      "// @public\nconst shared_2: string;\nexport { shared_2 as released }",
    );
    expect(names(mapSource(aliases), mapSource(OTHER), released)).toEqual([
      "added:removed",
    ]);
  });

  it.each([
    [
      "gains a union member",
      union("Released", "a", "b"),
      '// @public\nexport type Released = "a" | "b" | Unreleased;',
      "union-member-added",
    ],
    [
      "takes it as a member's type",
      object("Released", "readonly a: string"),
      object("Released", "readonly a: Unreleased"),
      "changed",
    ],
  ])(
    "counts a released declaration that %s of an unreleased type",
    (_, old, next, kind) => {
      expect(
        names(
          mapSource(old),
          mapSource(next, union("Unreleased", "x", "y")),
          mapSource(old),
        ),
      ).toEqual([`Released:${kind}`]);
    },
  );

  const WIDENED: [string, string, string] = [
    "Hidden",
    union("Hidden", "a", "b"),
    union("Hidden", "a", "b", "c"),
  ];

  /** The names reported when `Hidden`, exported since the release, is widened. */
  function widenedAgainst(released: Source): string[] {
    const [, old, next] = WIDENED;
    return names(mapSource(old), mapSource(next), released);
  }

  const warning = (symbol: string) =>
    `(ae-forgotten-export) The symbol "${symbol}" needs to be exported by the entry point index.d.ts`;

  it.each([
    [
      "above a declaration",
      `// Warning: ${warning("Hidden")}\n//\n// @public\nexport type Released = Hidden;`,
    ],
    [
      "above a member",
      `// @public\nexport interface Released {\n    // Warning: ${warning("Hidden")}\n    readonly a?: Hidden;\n}`,
    ],
    [
      "at the foot of the report",
      `// Warnings were encountered during analysis:\n//\n// dist/index.d.ts:3:5 - ${warning("Hidden")}`,
    ],
    [
      "with the number API Extractor adds to a name",
      `// Warning: ${warning("Hidden_2")}\n//\n// @public\nexport type Released = Hidden_2;`,
    ],
  ])(
    "counts a type the release used without exporting it, warned %s",
    (_, released) => {
      expect(widenedAgainst(mapSource(released))).toEqual([
        "Hidden:union-member-added",
      ]);
    },
  );

  it("counts every change when a forgotten export warning cannot be read", () => {
    const released = mapSource(
      "// Warning: (ae-forgotten-export) Hidden is not exported\n//\n// @public\nexport type Released = Hidden;",
    );
    expect(widenedAgainst(released)).toEqual(["Hidden:union-member-added"]);
  });

  it("counts a type the release used without exporting it, exported later under aliases", () => {
    const released = mapSource(
      `// Warning: ${warning("Hidden")}\n//\n// @public\nexport type Released = Hidden;`,
    );
    const aliased = (type: string) =>
      [
        "// @public",
        `type Hidden = ${type};`,
        "export { Hidden as One }",
        "export { Hidden as Two }",
      ].join("\n");
    expect(
      names(
        mapSource(aliased('"a" | "b"')),
        mapSource(aliased('"a"')),
        released,
      ),
    ).toEqual(["One:changed"]);
  });

  it.each([
    ["by its own name", "        accent,\n        Hidden"],
    ["under another name", "        accent,\n        inner as Hidden"],
    ["from a local name", "        accent,\n        Hidden as inner"],
  ])(
    "counts a type the release reached only through a namespace, %s",
    (_, members) => {
      const released = mapSource(
        `// @public (undocumented)\nexport namespace tokenValues {\n    export {\n${members}\n    }\n}`,
      );
      expect(widenedAgainst(released)).toEqual(["Hidden:union-member-added"]);
    },
  );

  it.each([
    ["a star export from outside the SDK", 'export * from "geojson";'],
    ["a namespace star export", 'export * as other from "@mapcairn/core";'],
    ["several names in one export", "export { one, Hidden }"],
    ["a default export", "export default one;"],
    [
      "a star export of a package that is not read",
      'export * from "@mapcairn/gone";',
    ],
    [
      "a star export of a subpath of a package that is not read",
      'export * from "@mapcairn/gone/contracts";',
    ],
    [
      "a star export of a package with no report at the tag",
      'export * from "@mapcairn/core";',
    ],
  ])("counts every change when a released report has %s", (_, line) => {
    expect(widenedAgainst(mapSource(OTHER, line))).toEqual([
      "Hidden:union-member-added",
    ]);
  });

  it("counts the removal of a star export, which names nothing to look up", () => {
    const star = 'export * from "@mapcairn/core";';
    const kept = "export { ScaleBar }";
    const before = sourceOf({ [SDK]: report(kept, star) });
    const after = sourceOf({ [SDK]: report(kept) });
    expect(names(before, after, before)).toEqual([`${star}:removed`]);
  });

  it.each([
    [
      "export of several names",
      "export { one, two }",
      null,
      "export { one, two }:removed",
    ],
    [
      "block that holds a star export beside a name",
      'export { one }\nexport * from "@mapcairn/core";',
      "export { one }",
      "export { one }:changed",
    ],
    [
      "module augmentation",
      'declare module "react" {\n    interface A {\n        a: string;\n    }\n}',
      'declare module "react" {\n    interface A {\n        b: string;\n    }\n}',
      'declare module "react" {:changed',
    ],
    [
      "block of imports",
      "import type { A } from '@mapcairn/core';\nimport type { B } from '@mapcairn/core';",
      "import type { A } from '@mapcairn/core';",
      "import type { A } from '@mapcairn/core';:changed",
    ],
    [
      "part of a declaration that a blank line splits off",
      "    readonly a: string;\n}",
      "    readonly a: number;\n}",
      "readonly a: string;:removed",
    ],
  ])(
    "counts a change to a %s, since its name cannot be told",
    (_, old, next, expected) => {
      expect(
        names(
          mapSource(OTHER, old),
          mapSource(OTHER, ...(next === null ? [] : [next])),
          mapSource(OTHER),
        ),
      ).toContain(expected);
    },
  );
});

describe("isMarkedBreaking", () => {
  it("accepts a ! after the type, with or without a scope", () => {
    expect(isMarkedBreaking("refactor!: remove a field", "")).toBe(true);
    expect(isMarkedBreaking("feat(core)!: rename a port", "")).toBe(true);
  });

  it("accepts a BREAKING CHANGE footer in the description", () => {
    expect(
      isMarkedBreaking(
        "refactor: remove a field",
        "Fixes #1\n\nBREAKING CHANGE: dataCost is gone.",
      ),
    ).toBe(true);
  });

  it("does not accept an unmarked title, nor a ! inside the description text", () => {
    expect(isMarkedBreaking("refactor: remove a field", "")).toBe(false);
    expect(isMarkedBreaking("feat(docs): add a palette", "a ! b")).toBe(false);
  });
});

describe("runApiBreakingCheck", () => {
  it("fails a pull request by default", () => {
    expect(SEVERITY).toBe("error");
  });

  it("fails an unmarked breaking change with the default severity", () => {
    const lines: string[] = [];
    const code = runApiBreakingCheck({
      author: "someone",
      labels: [],
      title: "refactor: remove the data cost",
      body: "",
      before: REMOVAL_BEFORE,
      after: REMOVAL_AFTER,
      log: (line: string) => lines.push(line),
      summarise: () => undefined,
    });
    expect(code).toBe(1);
    expect(lines.join("\n")).toContain("::error");
  });

  it("passes the same change with the default severity when the description has a BREAKING CHANGE footer", () => {
    const code = runApiBreakingCheck({
      author: "someone",
      labels: [],
      title: "refactor: remove the data cost",
      body: "Removes it.\n\nBREAKING CHANGE: the data cost key is gone.",
      before: REMOVAL_BEFORE,
      after: REMOVAL_AFTER,
      log: () => undefined,
      summarise: () => undefined,
    });
    expect(code).toBe(0);
  });

  it("passes the same change with the default severity when the title carries a !", () => {
    const code = runApiBreakingCheck({
      author: "someone",
      labels: [],
      title: "refactor!: remove the data cost",
      body: "",
      before: REMOVAL_BEFORE,
      after: REMOVAL_AFTER,
      log: () => undefined,
      summarise: () => undefined,
    });
    expect(code).toBe(0);
  });

  function run(
    title: string,
    before: Source,
    after: Source,
    extra: {
      author?: string;
      labels?: string[];
      body?: string;
      severity?: string;
    } = {},
  ) {
    const lines: string[] = [];
    const summary: string[] = [];
    const code = runApiBreakingCheck({
      author: extra.author ?? "someone",
      labels: extra.labels ?? [],
      title,
      body: extra.body ?? "",
      before,
      after,
      log: (line: string) => lines.push(line),
      summarise: (text: string) => summary.push(text),
      severity: extra.severity ?? "error",
    });
    return { code, lines, summary };
  }

  it("fails the real removal under a refactor title, naming what to do", () => {
    const { code, lines } = run(
      "refactor: remove the data cost",
      REMOVAL_BEFORE,
      REMOVAL_AFTER,
    );
    expect(code).toBe(1);
    expect(lines.join("\n")).toContain("::error");
    expect(lines.join("\n")).toContain("MessageKey");
    expect(lines.join("\n")).toContain("refactor!:");
  });

  it("warns, and passes, on an unmarked breaking change when the severity is a warning", () => {
    const { code, lines } = run(
      "refactor: remove the data cost",
      REMOVAL_BEFORE,
      REMOVAL_AFTER,
      { severity: "warning" },
    );
    expect(code).toBe(0);
    expect(lines.join("\n")).toContain("::warning");
    expect(lines.join("\n")).not.toContain("::error");
  });

  it("passes the same removal when the title carries a !", () => {
    const { code, lines } = run(
      "refactor!: remove the data cost",
      REMOVAL_BEFORE,
      REMOVAL_AFTER,
    );
    expect(code).toBe(0);
    expect(lines).toEqual([]);
  });

  it("passes the same removal when the description ends with a BREAKING CHANGE footer", () => {
    const { code } = run(
      "refactor: remove the data cost",
      REMOVAL_BEFORE,
      REMOVAL_AFTER,
      {
        body: "Fixes #1\n\nBREAKING CHANGE: dataCost is removed.",
      },
    );
    expect(code).toBe(0);
  });

  it("passes the additive change under a feat(docs) title", () => {
    const { code, lines } = run(
      "feat(docs): colour the code blocks",
      ADDITIVE_BEFORE,
      ADDITIVE_AFTER,
    );
    expect(code).toBe(0);
    expect(lines).toEqual([]);
  });

  it("passes when no report changed", () => {
    expect(run("fix: a bug", REMOVAL_BEFORE, REMOVAL_BEFORE).code).toBe(0);
  });

  it("skips Release pull requests, by label and by title, and Dependabot", () => {
    const release = run("chore: x", REMOVAL_BEFORE, REMOVAL_AFTER, {
      labels: ["release"],
    });
    const titled = run("chore(release): 0.3.0", REMOVAL_BEFORE, REMOVAL_AFTER);
    const bot = run("build(deps): bump x", REMOVAL_BEFORE, REMOVAL_AFTER, {
      author: "dependabot[bot]",
    });
    expect([release.code, titled.code, bot.code]).toEqual([0, 0, 0]);
  });

  it("writes the findings to the job summary", () => {
    const { summary } = run(
      "refactor: remove the data cost",
      REMOVAL_BEFORE,
      REMOVAL_AFTER,
    );
    expect(summary.join("")).toContain("LayerDefinitionBase");
  });
});

describe("the step in ci.yml", () => {
  const workflow = readFileSync(
    path.join(REPO, ".github/workflows/ci.yml"),
    "utf8",
  );
  const build = workflow.slice(
    workflow.indexOf("\n  build:\n"),
    workflow.indexOf("\n  signatures:\n"),
  );

  it("runs in the build job, on pull requests, and passes the text through the environment", () => {
    const start = build.indexOf("scripts/apiBreakingCheck.mjs");
    expect(start).toBeGreaterThan(-1);
    const step = build.slice(
      build.lastIndexOf("      - name:", start),
      build.indexOf("\n      - ", start),
    );
    expect(step).toContain("github.event_name == 'pull_request'");
    expect(step).toContain("PR_TITLE: ${{ github.event.pull_request.title }}");
    expect(step).toContain("PR_BODY: ${{ github.event.pull_request.body }}");
    expect(step).toContain("BASE_REF: ${{ github.base_ref }}");
    expect(step.match(/\$\{\{/g)?.length).toBe(
      step.match(/^\s+(?:PR_\w+|BASE_REF): \$\{\{/gm)?.length ?? 0,
    );
  });
});

describe("escapeAnnotation", () => {
  it("escapes the characters a workflow command reads as its own syntax", () => {
    expect(escapeAnnotation("100% a\r\nb")).toBe("100%25 a%0D%0Ab");
  });

  it("keeps report text from adding a line to the log", () => {
    const before = sourceOf({
      [CORE]: report(
        '// @public\nexport interface Fill {\n    readonly pct: "50%";\n    readonly b: string;\n}',
      ),
    });
    const after = sourceOf({
      [CORE]: report(
        "// @public\nexport interface Fill {\n    readonly b: string;\n}",
      ),
    });
    const lines: string[] = [];
    runApiBreakingCheck({
      author: "a",
      labels: [],
      title: "fix: x",
      body: "",
      before,
      after,
      log: (line: string) => lines.push(line),
      summarise: () => undefined,
    });
    expect(lines.join("\n")).toContain("50%25");
    expect(lines.join("\n")).not.toContain('"50%"');
  });
});

describe("readReports", () => {
  function repository(): string {
    const root = mkdtempSync(path.join(tmpdir(), "api-breaking-"));
    const git = (...args: string[]) => execFileSync("git", args, { cwd: root });
    git("init", "-q", "-b", "main");
    git("config", "user.email", "a@example.com");
    git("config", "user.name", "A");
    mkdirSync(path.join(root, "packages/core/api"), { recursive: true });
    writeFileSync(path.join(root, CORE), report(layerBaseBlock(true)));
    git("add", ".");
    git("commit", "-q", "-m", "base");
    git("update-ref", "refs/remotes/origin/main", "HEAD");
    return root;
  }

  it("reads the base and head reports, and sees a package absent in the base", () => {
    const root = repository();
    mkdirSync(path.join(root, "packages/theme/api"), { recursive: true });
    writeFileSync(path.join(root, THEME), report(NAMESPACE_AFTER));
    execFileSync("git", ["add", "."], { cwd: root });
    execFileSync("git", ["commit", "-q", "-m", "theme"], { cwd: root });
    const reports = readReports("main", root);
    expect(reports.before.read(CORE)).toContain("LayerDefinitionBase");
    expect(reports.before.read(THEME)).toBeNull();
    expect(reports.after.read(THEME)).toContain("tokenValues");
  });

  it("reads the reports at the newest release tag, and none when there is no tag", () => {
    const root = repository();
    expect(readReports("main", root).released).toBeNull();
    execFileSync("git", ["tag", "v0.1.0"], { cwd: root });
    mkdirSync(path.join(root, "packages/theme/api"), { recursive: true });
    writeFileSync(path.join(root, THEME), report(NAMESPACE_AFTER));
    execFileSync("git", ["add", "."], { cwd: root });
    execFileSync("git", ["commit", "-q", "-m", "theme"], { cwd: root });
    const { released } = readReports("main", root);
    expect(released.read(CORE)).toContain("LayerDefinitionBase");
    expect(released.read(THEME)).toBeNull();
  });

  it("reads the packages of the release tag, so a package removed since is listed there and not at HEAD", () => {
    const root = repository();
    const git = (...args: string[]) => execFileSync("git", args, { cwd: root });
    const legacy = "packages/legacy/api/index.api.md";
    mkdirSync(path.join(root, "packages/legacy/api"), { recursive: true });
    writeFileSync(
      path.join(root, legacy),
      report("// @public\nexport function gone(): void;"),
    );
    git("add", ".");
    git("commit", "-q", "-m", "legacy");
    git("tag", "v1.0.0");
    git("rm", "-q", "-r", "packages/legacy");
    git("commit", "-q", "-m", "remove legacy");
    git("update-ref", "refs/remotes/origin/main", "HEAD~1");
    const { before, after, released } = readReports("main", root);
    expect(released.list("packages/legacy/api")).toEqual(["index.api.md"]);
    expect(released.packages()).toContain("legacy");
    expect(after.packages()).not.toContain("legacy");
    expect(
      breakingApiChanges(before, after, released).map(
        (change: { package: string; name: string }) =>
          `${change.package}:${change.name}`,
      ),
    ).toEqual(["@mapcairn/legacy:gone"]);
  });

  it("takes the newest release tag by version, not by name or by date", () => {
    const root = repository();
    const git = (...args: string[]) => execFileSync("git", args, { cwd: root });
    const tagWith = (tag: string, text: string) => {
      writeFileSync(path.join(root, CORE), report(text));
      git("add", ".");
      git("commit", "-q", "-m", tag);
      git("tag", tag);
    };
    tagWith("v0.10.0", "// @public\nexport const ten = 10;");
    tagWith("v0.9.0", "// @public\nexport const nine = 9;");
    tagWith("v0.11.0-rc.1", "// @public\nexport const eleven = 11;");
    const { released } = readReports("main", root);
    expect(released.read(CORE)).toContain("eleven");
  });

  it("throws, so the check is skipped with a warning, when the release tag holds no API report", () => {
    const root = repository();
    const git = (...args: string[]) => execFileSync("git", args, { cwd: root });
    git("rm", "-q", "-r", "packages");
    writeFileSync(path.join(root, "README.md"), "x");
    git("add", ".");
    git("commit", "-q", "-m", "no reports");
    git("tag", "v1.0.0");
    expect(() => readReports("main", root)).toThrow(/holds no API reports/);
  });

  it("throws when the release tag cannot be listed as a tree", () => {
    const root = repository();
    const blob = execFileSync("git", ["rev-parse", `HEAD:${CORE}`], {
      cwd: root,
    })
      .toString()
      .trim();
    execFileSync("git", ["tag", "v1.0.0", blob], { cwd: root });
    expect(() => readReports("main", root)).toThrow(/could not be read/);
    expect(() => releasedReports("v1.0.0", root)).toThrow(/could not be read/);
  });

  it("returns null when the base branch is missing", () => {
    expect(readReports("no-such-branch", repository())).toBeNull();
  });

  it("returns null when the base shares no history with HEAD", () => {
    const root = repository();
    execFileSync("git", ["checkout", "-q", "--orphan", "other"], { cwd: root });
    execFileSync("git", ["commit", "-q", "--allow-empty", "-m", "x"], {
      cwd: root,
    });
    expect(readReports("main", root)).toBeNull();
  });
});

describe("runFromEnvironment", () => {
  it("skips with a warning, and passes, when the base branch cannot be read", () => {
    const lines: string[] = [];
    const code = runFromEnvironment(
      { BASE_REF: "no-such-branch", PR_TITLE: "fix: x" },
      (line: string) => lines.push(line),
      () => undefined,
    );
    expect(code).toBe(0);
    expect(lines).toHaveLength(1);
    expect(lines[0]).toContain("::warning title=Breaking API check skipped::");
  });
});
