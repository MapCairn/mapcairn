// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import type { RouteConfigEntry } from "@react-router/dev/routes";
import { describe, expect, it } from "vitest";
import { routePaths } from "./routePaths";
import routes from "./routes";

/** The pages and files the Worker answers itself, which React Router must not also have. */
const SERVED_BY_THE_WORKER = [
  "",
  "map",
  "log-error",
  "privacy",
  "design",
  "design/two-maps",
  "robots.txt",
  "sitemap.xml",
  "llms.txt",
  "llms-full.txt",
  "index.md",
];

describe("the route table", () => {
  it("holds no route, because the Worker renders every page itself", () => {
    expect(routePaths(routes as RouteConfigEntry[])).toEqual([]);
  });

  it("holds no page or file the Worker serves itself", () => {
    const paths = routePaths(routes as RouteConfigEntry[]);
    for (const path of SERVED_BY_THE_WORKER) {
      expect(paths, path).not.toContain(path);
    }
  });
});
