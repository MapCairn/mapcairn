// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
/** Microseconds in a millisecond, the unit `process.threadCpuUsage` reports in. */
const MICROSECONDS_PER_MILLISECOND = 1000;

/** Processor time in microseconds, as Node reports it. */
interface CpuUsage {
  readonly user: number;
  readonly system: number;
}

/**
 * The part of Node's `process` this file reads. The package is built without
 * Node's types, and only tests, which run in Node, call `cpuMillis`.
 */
declare const process: {
  threadCpuUsage(previous?: CpuUsage): CpuUsage;
};

/**
 * Runs `work` and reports the processor time this thread spent on it, in
 * milliseconds. A test that bounds how long a parser takes reads this rather
 * than the clock: when the machine is busy the thread is paused, the clock
 * keeps running and a wall-clock bound fails with no fault in the code, while
 * the processor time of the same work stays close to what it is when idle.
 */
export function cpuMillis(work: () => void): number {
  const before = process.threadCpuUsage();
  work();
  const { user, system } = process.threadCpuUsage(before);
  return (user + system) / MICROSECONDS_PER_MILLISECOND;
}
