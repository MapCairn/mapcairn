// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { describe, expect, it } from "vitest";
import { routePaths } from "../routePaths";
import routes from "../routes";
import { reactRouterPaths } from "./reactRouterPaths";

/** The pages in a list, without the data and manifest requests React Router makes for them. */
function pagesOnly(paths: readonly string[]): string[] {
  return paths.filter(
    (path) => !path.endsWith(".data") && path !== "/__manifest",
  );
}

describe("reactRouterPaths", () => {
  it("lists every page and resource the route table serves, and no other", () => {
    expect(pagesOnly(reactRouterPaths()).sort()).toEqual(
      routePaths(routes)
        .map((path) => `/${path}`)
        .sort(),
    );
  });

  it("names no page that has moved to the Worker", () => {
    const paths = reactRouterPaths();
    for (const moved of [
      "/map",
      "/design",
      "/design/two-maps",
      "/privacy",
      "/robots.txt",
      "/sitemap.xml",
      "/llms.txt",
      "/llms-full.txt",
      "/index.md",
    ]) {
      expect(paths).not.toContain(moved);
    }
    expect(paths.join(" ")).not.toContain("/design");
  });

  it("hands over only its route manifest while the route table is empty, and a data request for each page it gains", () => {
    expect(reactRouterPaths()).toEqual(["/__manifest"]);
  });
});
