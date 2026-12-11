// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { LayerError } from "@mapcairn/core";
import { describe, expect, it } from "vitest";
import { errorKind } from "./layerStatus";

describe("errorKind", () => {
  it("is the kind of a layer error, and network for anything else, as a failed fetch throws", () => {
    expect(errorKind(new LayerError("invalid"))).toBe("invalid");
    expect(errorKind(new LayerError("aborted"))).toBe("aborted");
    expect(errorKind(new TypeError("Failed to fetch"))).toBe("network");
    expect(errorKind("boom")).toBe("network");
  });
});
