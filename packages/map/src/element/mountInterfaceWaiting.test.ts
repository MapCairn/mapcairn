// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { EN_GB_CATALOGUE } from "@mapcairn/core";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ELEMENTS_LOAD_TIMEOUT_MS } from "../host/waitLimit";
import {
  container,
  destroyMounted,
  drawn,
  harness,
  mountOn,
} from "./elementTestHarness";

/** The private elements, which a test lets arrive when it says so. */
const gate = vi.hoisted(() => ({
  state: { status: "loading" } as { status: string; value?: unknown },
  listeners: new Set<() => void>(),
  settle(next: { status: string; value?: unknown }) {
    gate.state = next;
    for (const listener of [...gate.listeners]) {
      listener();
    }
  },
}));

vi.mock("../lit/privateElements", () => ({
  privateElements: {
    define: () => Promise.resolve(),
    state: () => gate.state,
    subscribe: (listener: () => void) => {
      gate.listeners.add(listener);
      return () => {
        gate.listeners.delete(listener);
      };
    },
  },
}));

const NOTICE = EN_GB_CATALOGUE["app.banner.engineFailed"];

async function arrive(): Promise<void> {
  const { definePrivateElements } = await import("../lit/elements");
  gate.settle({ status: "ready", value: definePrivateElements() });
}

describe("a mounted map before its interface has loaded", () => {
  afterEach(() => {
    destroyMounted();
    vi.useRealTimers();
    gate.state = { status: "loading" };
    gate.listeners.clear();
  });

  it("draws only the live regions and starts no engine, then draws the whole interface at once", async () => {
    const tools = harness();
    const element = container();
    const handle = mountOn(element, tools);
    await Promise.resolve();

    expect(element.querySelector("[data-map-host]")).toBeNull();
    expect(element.querySelector('[role="status"]')).not.toBeNull();
    expect(element.querySelector('[role="alert"]')).not.toBeNull();
    expect(tools.adapters).toHaveLength(0);

    await arrive();
    await drawn(handle);

    expect(element.querySelector("[data-map-host]")).not.toBeNull();
    expect(tools.adapters).toHaveLength(1);
  });

  it("draws the interface before the live regions, so the regions stay last", async () => {
    const element = container();
    const handle = mountOn(element, harness());
    await arrive();
    await drawn(handle);

    const last = [...element.children].slice(-2);
    expect(last.map((node) => node.getAttribute("role"))).toEqual([
      "status",
      "alert",
    ]);
  });

  it("says the map could not start when the load never settles, and stays so if it arrives later", async () => {
    vi.useFakeTimers();
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const tools = harness();
    const element = container();
    const handle = mountOn(element, tools);
    handle.ready.catch(() => undefined);

    vi.advanceTimersByTime(ELEMENTS_LOAD_TIMEOUT_MS);
    expect(element.querySelector("[data-map-host]")?.textContent).toBe(NOTICE);

    await arrive();
    expect(element.querySelector("[data-map-host]")?.textContent).toBe(NOTICE);
    expect(tools.adapters).toHaveLength(0);
  });

  it("stops counting once the load has arrived", async () => {
    vi.useFakeTimers();
    const gaveUp = vi
      .spyOn(console, "error")
      .mockImplementation(() => undefined);
    const element = container();
    mountOn(element, harness());

    await arrive();
    vi.advanceTimersByTime(ELEMENTS_LOAD_TIMEOUT_MS * 2);

    expect(gaveUp).not.toHaveBeenCalled();
    expect(element.querySelector("[data-map-host]")?.textContent).not.toBe(
      NOTICE,
    );
  });

  it("draws nothing for a map that was removed before the load arrived", async () => {
    const tools = harness();
    const element = container();
    const handle = mountOn(element, tools);
    handle.destroy();

    await arrive();

    expect(element.childElementCount).toBe(0);
    expect(tools.adapters).toHaveLength(0);
  });
});
