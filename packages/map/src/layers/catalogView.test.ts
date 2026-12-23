// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import {
  type CatalogRefresh,
  type CatalogState,
  SAMPLE_FEED_LAYER,
} from "@mapcairn/core";
import { describe, expect, it } from "vitest";
import { catalogView, hidesSection, loadFailed } from "./catalogView";

const FAILED: CatalogState = { status: "failed", reason: "network" };

function ready(refresh: CatalogRefresh, skipped = 0): CatalogState {
  return {
    status: "ready",
    layers: [SAMPLE_FEED_LAYER],
    skipped: Array.from({ length: skipped }, () => ({ problems: ["x"] })),
    refresh,
  };
}

describe("catalogView", () => {
  it("reads a loading or failed catalog as having no skipped definitions and no refresh", () => {
    expect(catalogView({ status: "loading" }, true)).toEqual({
      status: "loading",
      skipped: 0,
      refresh: "idle",
      failed: false,
      awaited: true,
    });
    expect(catalogView(FAILED, true).status).toBe("failed");
  });

  it("counts the skipped definitions of a ready catalog and carries its refresh state", () => {
    expect(catalogView(ready("failed", 3), false)).toEqual({
      status: "ready",
      skipped: 3,
      refresh: "failed",
      failed: true,
      awaited: false,
    });
  });
});

describe("loadFailed", () => {
  it("is true for a failed load and for a failed refresh, and for nothing else", () => {
    expect(loadFailed(FAILED)).toBe(true);
    expect(loadFailed(ready("failed"))).toBe(true);
    expect(loadFailed(ready("idle"))).toBe(false);
    expect(loadFailed(ready("loading"))).toBe(false);
    expect(loadFailed({ status: "loading" })).toBe(false);
  });

  it("is what the view reports as failed", () => {
    expect(catalogView(FAILED, true).failed).toBe(true);
    expect(catalogView(ready("failed"), true).failed).toBe(true);
    expect(catalogView(ready("idle"), true).failed).toBe(false);
  });
});

describe("hidesSection", () => {
  it("hides the section only for a host whose first state was ready and empty", () => {
    const empty = catalogView(ready("idle"), false);
    expect(hidesSection(empty, 0)).toBe(true);
    expect(hidesSection(empty, 1)).toBe(false);
    expect(hidesSection({ ...empty, awaited: true }, 0)).toBe(false);
  });

  it("shows the section for a catalog that is loading or has failed, whatever the host started as", () => {
    expect(hidesSection(catalogView({ status: "loading" }, false), 0)).toBe(
      false,
    );
    expect(hidesSection(catalogView(FAILED, false), 0)).toBe(false);
  });
});
