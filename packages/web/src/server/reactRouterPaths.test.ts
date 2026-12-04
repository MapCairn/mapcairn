// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { describe, expect, it } from "vitest";
import { routePaths } from "../routePaths";
import routes from "../routes";
import { reactRouterPaths } from "./reactRouterPaths";

describe("reactRouterPaths", () => {
  it("hands over only the router's route manifest while the route table is empty", () => {
    expect(routePaths(routes)).toEqual([]);
    expect(reactRouterPaths()).toEqual(["/__manifest"]);
  });
});
