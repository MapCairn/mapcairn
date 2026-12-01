// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { describe, expect, it, vi } from "vitest";
import { heldWhile } from "./heldWhile";

function tracked() {
  const stop = vi.fn();
  const start = vi.fn(() => stop);
  return { start, stop };
}

describe("heldWhile", () => {
  it("starts nothing while there is no key", () => {
    const { start } = tracked();

    heldWhile().sync(null, start);

    expect(start).not.toHaveBeenCalled();
  });

  it("starts once for a key and keeps it while the key is the same", () => {
    const { start, stop } = tracked();
    const held = heldWhile();

    held.sync("open", start);
    held.sync("open", start);

    expect(start).toHaveBeenCalledOnce();
    expect(stop).not.toHaveBeenCalled();
  });

  it("stops what it holds before it starts for another key", () => {
    const first = tracked();
    const second = tracked();
    const held = heldWhile();

    held.sync("open:above", first.start);
    held.sync("open:beside", second.start);

    expect(first.stop).toHaveBeenCalledOnce();
    expect(second.start).toHaveBeenCalledOnce();
    expect(first.stop.mock.invocationCallOrder[0]).toBeLessThan(
      second.start.mock.invocationCallOrder[0] ?? 0,
    );
  });

  it("stops when the key goes, and once only", () => {
    const { start, stop } = tracked();
    const held = heldWhile();

    held.sync("open", start);
    held.sync(null, start);
    held.stop();

    expect(stop).toHaveBeenCalledOnce();
  });

  it("starts again for the same key after it was stopped", () => {
    const { start } = tracked();
    const held = heldWhile();

    held.sync("open", start);
    held.stop();
    held.sync("open", start);

    expect(start).toHaveBeenCalledTimes(2);
  });

  it("takes any value as a key, compared with Object.is", () => {
    const { start } = tracked();
    const held = heldWhile();
    const host = {};

    held.sync(host, start);
    held.sync(host, start);
    held.sync({}, start);

    expect(start).toHaveBeenCalledTimes(2);
  });
});
