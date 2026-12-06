// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { EN_GB_CATALOGUE } from "../messages/en-GB";
import { isHostMessageKey } from "./hostKeys";

/**
 * A language pack leaves out the keys only the reference host shows, which
 * `HostMessageKey` names by prefix. This keeps the prefix honest: a key the
 * SDK's packages use must not be a host key, because a pack would then lack it.
 * The reverse is not enforced: a key only `packages/web/src` names may be an SDK
 * key (the host's own `host.*` and `app.*` text is in every pack, as the type
 * says), so the test cannot tell a host key from an SDK key by where it is used.
 * It reads string literals only, so a key built at run time is out of its sight.
 */

const REPO = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../../..",
);

/** Source files of a folder, with no test, no catalogue and no pack. */
function sourcesIn(folder: string): string[] {
  return readdirSync(path.join(REPO, folder), { recursive: true })
    .map(String)
    .filter(
      (file) =>
        /\.tsx?$/.test(file) &&
        !/\.test\.tsx?$/.test(file) &&
        !/(?:^|[\\/])(?:languages|lint)[\\/]/.test(file) &&
        !/(?:^|[\\/])(?:en-GB|messages)\.ts$/.test(file),
    )
    .map((file) => readFileSync(path.join(REPO, folder, file), "utf8"));
}

/** The keys a set of sources names as string literals. */
function keysNamedIn(sources: readonly string[]): Set<string> {
  const named = new Set<string>();
  for (const source of sources) {
    for (const [, key] of source.matchAll(
      /["'`]([a-zA-Z0-9-]+(?:\.[a-zA-Z0-9-]+)+)["'`]/g,
    )) {
      if (key !== undefined && key in EN_GB_CATALOGUE) {
        named.add(key);
      }
    }
  }
  return named;
}

describe("the host keys", () => {
  it("are not named by the SDK packages that a language pack serves", () => {
    const sdk = keysNamedIn([
      ...sourcesIn("packages/core/src"),
      ...sourcesIn("packages/map/src"),
      ...sourcesIn("packages/adapter-maplibre/src"),
      ...sourcesIn("packages/sdk/src"),
    ]);
    expect([...sdk].filter((key) => isHostMessageKey(key))).toEqual([]);
  });

  it("are neither empty nor all of English", () => {
    const keys = Object.keys(EN_GB_CATALOGUE);
    const host = keys.filter((key) => isHostMessageKey(key));
    expect(host.length).toBeGreaterThan(0);
    expect(host.length).toBeLessThan(keys.length);
  });
});
