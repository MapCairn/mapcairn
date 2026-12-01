// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { describe, expect, it, vi } from "vitest";
import { memoLast } from "./memoLast";

describe("memoLast", () => {
  it("keeps the last value while the inputs are the same, and makes a new one when any changes", () => {
    const memo = memoLast<object>();
    const make = vi.fn(() => ({}));
    const input = {};
    const first = memo([input, 1], make);

    expect(memo([input, 1], make)).toBe(first);
    expect(memo([input, 2], make)).not.toBe(first);
    expect(memo([{}, 2], make)).not.toBe(first);
    expect(make).toHaveBeenCalledTimes(3);
  });

  it("makes a new value when the number of inputs changes", () => {
    const memo = memoLast<object>();
    const first = memo([1], () => ({}));

    expect(memo([1, undefined], () => ({}))).not.toBe(first);
  });

  it("keeps a made null, and compares NaN with itself", () => {
    const memo = memoLast<null>();
    const make = vi.fn(() => null);
    memo([Number.NaN], make);
    memo([Number.NaN], make);

    expect(make).toHaveBeenCalledOnce();
  });
});
