// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { existsSync, readFileSync } from "node:fs";
import { builtinModules } from "node:module";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const ENTRY = fileURLToPath(new URL("./app.ts", import.meta.url));

/** An import or export that brings a value: `import type` and `export type` are left out. */
const VALUE_IMPORT =
  /^(?:import|export)\s+(?!type\b)(?:[^"';]*?\s+from\s+)?["']([^"']+)["']/gm;

const NODE_BUILTINS = new Set(builtinModules);

function resolveLocal(from: string, specifier: string): string | undefined {
  const base = resolve(dirname(from), specifier);
  return [base, `${base}.ts`, `${base}.mjs`, `${base}.tsx`].find(
    (path) => existsSync(path) && !path.endsWith("/"),
  );
}

/**
 * Every module specifier the Worker's own files import as a value, following
 * the relative imports from `app.ts` through the site's sources.
 */
function workerImports(): string[] {
  const seen = new Set<string>();
  const found: string[] = [];
  const pending = [ENTRY];
  for (let file = pending.pop(); file !== undefined; file = pending.pop()) {
    if (seen.has(file)) {
      continue;
    }
    seen.add(file);
    for (const [, specifier = ""] of readFileSync(file, "utf8").matchAll(
      VALUE_IMPORT,
    )) {
      found.push(specifier);
      const local = specifier.startsWith(".")
        ? resolveLocal(file, specifier)
        : undefined;
      if (local !== undefined) {
        pending.push(local);
      }
    }
  }
  return found;
}

describe("the Worker's imports", () => {
  it("reach no Node built-in module, which the Worker runs without", () => {
    const imports = workerImports();

    expect(imports).toContain("./mcpEndpoint");
    expect(
      imports.filter(
        (specifier) =>
          specifier.startsWith("node:") || NODE_BUILTINS.has(specifier),
      ),
    ).toEqual([]);
  });
});
