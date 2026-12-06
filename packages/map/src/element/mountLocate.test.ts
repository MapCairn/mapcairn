// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
/** Locate me on a mounted map: what shows and is said while a request waits. */
import { FakeLocationProvider } from "@mapcairn/core";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  button,
  container,
  destroyMounted,
  drawn,
  harness,
  mountOn,
} from "./elementTestHarness";

afterEach(() => {
  vi.useRealTimers();
  destroyMounted();
});

/** The documented wait before the line shows, written out so a change to the constant fails. */
const FEEDBACK_DELAY_MS = 400;
/** Longer than a message that dismisses itself stays, and than the browser's own limit on a request. */
const LONG_WAIT_MS = 60_000;
const LINE = "Finding your location...";

/** A map whose Locate me was just pressed and is held, with its timers under the test's hand. */
async function locating() {
  const location = new FakeLocationProvider();
  const held = location.holdNext();
  const tools = harness();
  const element = container();
  await drawn(
    mountOn(element, tools, { tools: ["locate"], services: { location } }),
  );
  const locate = await button(element, "Locate me");
  vi.useFakeTimers({
    toFake: [
      "setTimeout",
      "clearTimeout",
      "requestAnimationFrame",
      "cancelAnimationFrame",
      "Date",
    ],
  });
  locate.click();
  const line = () =>
    element.querySelector<HTMLElement>('[data-testid="locate-status"]');
  const pass = (ms: number) => vi.advanceTimersByTimeAsync(ms);
  return { element, location, held, line, pass };
}

describe("a locate request that has to wait", () => {
  it("shows nothing before the wait has lasted a moment", async () => {
    const { line, pass } = await locating();

    await pass(FEEDBACK_DELAY_MS - 1);

    expect(line()).toBeNull();
  });

  it("says once, in a status line, that the location is being found", async () => {
    const { element, line, pass } = await locating();

    await pass(FEEDBACK_DELAY_MS + 100);

    expect(line()?.querySelector('[role="status"]')?.textContent).toBe(LINE);
    expect(element.textContent?.split(LINE)).toHaveLength(2);
  });

  it("stays, and keeps looking, however long the request takes", async () => {
    const { location, line, pass } = await locating();

    await pass(LONG_WAIT_MS);

    expect(line()).not.toBeNull();
    expect(location.locateCalls[0]?.signal?.aborted).toBe(false);
  });

  it("cancels the request when the line is dismissed", async () => {
    const { location, line, pass } = await locating();
    await pass(FEEDBACK_DELAY_MS + 100);

    line()?.querySelector<HTMLElement>("button[aria-label='Dismiss']")?.click();
    await pass(100);

    expect(location.locateCalls[0]?.signal?.aborted).toBe(true);
    expect(line()).toBeNull();
  });

  it("takes the line away when the fix arrives", async () => {
    const { held, location, line, pass } = await locating();
    await pass(FEEDBACK_DELAY_MS + 100);

    held.resolve({
      position: { lat: 1, lng: 2 },
      accuracyMetres: 10,
      timestamp: 0,
    });
    await pass(100);

    expect(line()).toBeNull();
    expect(location.locateCalls).toHaveLength(1);
  });
});
