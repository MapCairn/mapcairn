// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import type { RouteConfigEntry } from "@react-router/dev/routes";
import { afterEach, describe, expect, it, vi } from "vitest";
import { routePaths } from "./routePaths";

/** The route table as a build in `mode` sees it. */
async function routesFor(mode: string): Promise<RouteConfigEntry[]> {
  vi.resetModules();
  vi.stubEnv("MODE", mode);
  const { default: routes } = await import("./routes");
  return routes as RouteConfigEntry[];
}

/** The layout entry that has `file`, found at any depth, and the entries one level above it. */
function find(
  entries: readonly RouteConfigEntry[],
  file: string,
): RouteConfigEntry | undefined {
  for (const entry of entries) {
    if (entry.file === file) {
      return entry;
    }
    const inside = find(entry.children ?? [], file);
    if (inside !== undefined) {
      return inside;
    }
  }
  return undefined;
}

/** The files of an entry's direct children. */
const childFiles = (entry: RouteConfigEntry | undefined): string[] =>
  (entry?.children ?? []).map((child) => child.file);

describe("the route table", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  it("keeps the product page outside the app layout, so it builds no services", async () => {
    const routes = await routesFor("production");
    const appLayout = find(routes, "./routes/app.tsx");
    expect(routes.map((entry) => entry.file)).toContain("./routes/product.tsx");
    expect(find(appLayout?.children ?? [], "./routes/product.tsx")).toBe(
      undefined,
    );
  });

  it("puts /map in the app layout", async () => {
    for (const mode of ["production", "development", "e2e"]) {
      const appLayout = find(await routesFor(mode), "./routes/app.tsx");
      expect(childFiles(appLayout)).toEqual(
        expect.arrayContaining(["./routes/map.tsx"]),
      );
    }
  });

  it("holds no page or file the Worker serves itself", async () => {
    const served = [
      "privacy",
      "log-error",
      "robots.txt",
      "sitemap.xml",
      "llms.txt",
      "llms-full.txt",
      "index.md",
    ];
    for (const mode of ["production", "development", "e2e"]) {
      const paths = routePaths(await routesFor(mode));
      for (const path of served) {
        expect(paths, `${path} in ${mode}`).not.toContain(path);
      }
    }
  });

  it("puts the style guide's pages in the app layout, in a development or e2e build, and builds none otherwise", async () => {
    for (const mode of ["development", "e2e"]) {
      const routes = await routesFor(mode);
      expect(childFiles(find(routes, "./routes/app.tsx"))).toEqual(
        expect.arrayContaining([
          "./routes/design.tsx",
          "./routes/design.two-maps.tsx",
        ]),
      );
    }
    const production = await routesFor("production");
    expect(find(production, "./routes/design.tsx")).toBe(undefined);
    expect(find(production, "./routes/design.two-maps.tsx")).toBe(undefined);
  });
});
