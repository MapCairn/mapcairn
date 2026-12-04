// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { describe, expect, it, vi } from "vitest";
import { routePaths } from "../routePaths";
import { reactRouterPaths } from "./reactRouterPaths";

/** The route table as a build in `mode` sees it, as paths with a leading slash. */
async function tablePaths(mode: string): Promise<string[]> {
  vi.resetModules();
  vi.stubEnv("MODE", mode);
  const { default: routes } = await import("../routes");
  vi.unstubAllEnvs();
  return routePaths(routes).map((path) => `/${path}`);
}

/** The pages in a list, without the data and manifest requests React Router makes for them. */
function pagesOnly(paths: readonly string[]): string[] {
  return paths.filter(
    (path) => !path.endsWith(".data") && path !== "/__manifest",
  );
}

describe("reactRouterPaths", () => {
  it("lists every page and resource the route table serves, and no other, in a production build", async () => {
    expect(pagesOnly(reactRouterPaths("production")).sort()).toEqual(
      (await tablePaths("production"))
        .map((path) => (path === "/" ? "/" : path))
        .sort(),
    );
  });

  it("adds the style guide's pages in development and e2e builds, as the route table does", async () => {
    for (const mode of ["development", "e2e"]) {
      expect(pagesOnly(reactRouterPaths(mode)).sort()).toEqual(
        (await tablePaths(mode)).sort(),
      );
    }
  });

  it("leaves the style guide out of every other mode, so a production request for it is not found", () => {
    for (const mode of ["production", "staging", "test", ""]) {
      expect(reactRouterPaths(mode).join(" ")).not.toContain("/design");
    }
  });

  it("names no page that has moved to the Worker, nor the index's data request", () => {
    const paths = reactRouterPaths("e2e");
    for (const moved of [
      "/",
      "/_root.data",
      "/privacy",
      "/log-error",
      "/robots.txt",
      "/sitemap.xml",
      "/llms.txt",
      "/llms-full.txt",
      "/index.md",
    ]) {
      expect(paths).not.toContain(moved);
    }
  });

  it("includes the data requests React Router makes for each page, and its manifest, so a loader's data is still served", () => {
    const paths = reactRouterPaths("production");
    expect(paths).toContain("/map.data");
    expect(paths).toContain("/__manifest");
  });
});
