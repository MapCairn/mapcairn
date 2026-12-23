// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { describe, expect, it } from "vitest";
import type { UrlStateValue } from "../ports/url";
import { parseUrlHash, serializeUrlHash } from "./index";

describe("shapes in the hash", () => {
  it("reads a shapes parameter made of link-safe characters", () => {
    expect(parseUrlHash("#map=3/1/2&shapes=gAbC.p_-9").shapes).toBe(
      "gAbC.p_-9",
    );
  });

  it("ignores a shapes parameter with anything else in it, or one that is too long", () => {
    expect(parseUrlHash("#shapes=a%20b")).toEqual({});
    expect(parseUrlHash("#shapes=a<b")).toEqual({});
    expect(parseUrlHash("#shapes=")).toEqual({});
    expect(parseUrlHash(`#shapes=${"A".repeat(2001)}`)).toEqual({});
  });

  it("writes shapes last, after the view, basemap and layers", () => {
    expect(
      serializeUrlHash({
        basemapId: "positron",
        shapes: "pAAAA",
      }),
    ).toBe("#basemap=positron&shapes=pAAAA");
  });

  it("leaves out shapes that are not link-safe", () => {
    expect(serializeUrlHash({ shapes: "a b" })).toBe("");
    expect(serializeUrlHash({ shapes: "" })).toBe("");
  });

  it("round-trips", () => {
    const value: UrlStateValue = { shapes: "gAbC.p_-9" };
    expect(parseUrlHash(serializeUrlHash(value))).toEqual(value);
  });
});
