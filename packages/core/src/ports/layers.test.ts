// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { describe, expect, it } from "vitest";
import { samplePoint } from "../fakes/layerFixtures";
import { readLoadResult } from "./layers";

describe("readLoadResult", () => {
  const features = [samplePoint("a"), samplePoint("b")];

  it("reads a bare list as a result that is not truncated", () => {
    expect(readLoadResult(features)).toEqual({ features, truncated: false });
  });

  it("reads a result with no truncated flag as not truncated", () => {
    expect(readLoadResult({ features })).toEqual({
      features,
      truncated: false,
    });
  });

  it("keeps the truncated flag a source set", () => {
    expect(readLoadResult({ features, truncated: true })).toEqual({
      features,
      truncated: true,
    });
  });
});
