// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { describe, expect, it } from "vitest";
import { cpuMillis } from "./cpuMillis";

/** Blocks this thread without using the processor, as a busy machine does. */
function idle(milliseconds: number): void {
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, milliseconds);
}

describe("cpuMillis", () => {
  it("counts the time the work spends running, not the time it spends waiting", () => {
    const started = performance.now();
    const used = cpuMillis(() => idle(100));

    expect(performance.now() - started).toBeGreaterThanOrEqual(99);
    expect(used).toBeLessThan(50);
  });

  it("counts work that keeps the processor busy", () => {
    let sum = 0;
    const used = cpuMillis(() => {
      const until = performance.now() + 100;
      while (performance.now() < until) {
        sum += 1;
      }
    });

    expect(sum).toBeGreaterThan(0);
    expect(used).toBeGreaterThan(10);
  });

  it("runs the work once", () => {
    let runs = 0;
    cpuMillis(() => {
      runs += 1;
    });

    expect(runs).toBe(1);
  });
});
