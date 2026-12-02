// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { describe, expect, it, vi } from "vitest";
import { connectionRetry, type RetryableLayer } from "./connectionRetry";

const failed = (id: string, error: string): RetryableLayer => ({
  definition: { id },
  status: { kind: "error", error },
});
const loaded = (id: string): RetryableLayer => ({
  definition: { id },
  status: { kind: "loaded" },
});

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
    expect(setup({ layers: [failed("a", "server")] }).retry).toBeUndefined();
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
