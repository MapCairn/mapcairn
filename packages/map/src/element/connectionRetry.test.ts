// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { describe, expect, it, vi } from "vitest";
import { connectionRetry, type RetryableLayer } from "./connectionRetry";

const failed = (id: string, error: "network" | "invalid"): RetryableLayer => ({
  definition: { id },
  status: { kind: "error", error },
});
const loaded = (id: string): RetryableLayer => ({
  definition: { id },
  status: { kind: "ready", count: 1, updatedAt: 0 },
});

/** The status is the layer's own, so a reason or a kind it does not have is a type error. */
const NOT_A_REASON: RetryableLayer = {
  definition: { id: "a" },
  // @ts-expect-error "no-route" is not a reason a layer fails for
  status: { kind: "error", error: "no-route" },
};
const NOT_A_KIND: RetryableLayer = {
  definition: { id: "a" },
  // @ts-expect-error "loaded" is not a status kind
  status: { kind: "loaded" },
};

function setup(
  overrides: { tileError?: boolean; layers?: readonly RetryableLayer[] } = {},
) {
  const calls = {
    retryTiles: vi.fn(),
    retryLayer: vi.fn(),
    done: vi.fn(),
  };
  const retry = connectionRetry({
    tileError: overrides.tileError ?? false,
    layers: overrides.layers ?? [],
    ...calls,
  });
  return { retry, ...calls };
}

describe("connectionRetry", () => {
  it("offers nothing when no tile and no layer failed", () => {
    expect(setup({ layers: [loaded("a")] }).retry).toBeUndefined();
  });

  it("ignores a layer that failed for a reason other than the network", () => {
    expect(setup({ layers: [failed("a", "invalid")] }).retry).toBeUndefined();
  });

  it("takes only statuses a layer can have", () => {
    expect([NOT_A_REASON, NOT_A_KIND]).toHaveLength(2);
  });

  it("asks for the tiles, every layer that lacked a network, and then closes the notice", () => {
    const { retry, retryTiles, retryLayer, done } = setup({
      tileError: true,
      layers: [failed("a", "network"), loaded("b"), failed("c", "network")],
    });
    retry?.();
    expect(retryTiles).toHaveBeenCalledTimes(1);
    expect(retryLayer.mock.calls).toEqual([["a"], ["c"]]);
    expect(done).toHaveBeenCalledTimes(1);
  });

  it("is offered for a failed layer alone", () => {
    const { retry, retryLayer } = setup({ layers: [failed("a", "network")] });
    retry?.();
    expect(retryLayer).toHaveBeenCalledWith("a");
  });
});
