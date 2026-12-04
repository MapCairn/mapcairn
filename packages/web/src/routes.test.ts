// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import type { RouteConfigEntry } from "@react-router/dev/routes";
import { describe, expect, it } from "vitest";
import { routePaths } from "./routePaths";
import routes from "./routes";

describe("the route table", () => {
  it("holds no route, because the Worker renders every page itself", () => {
    expect(routePaths(routes as RouteConfigEntry[])).toEqual([]);
  });
});
