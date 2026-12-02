// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import {
  createFakeServices,
  DEFAULT_FAKE_FIX,
  formatMessage,
  LocationError,
  type Message,
  PortAbortError,
  type UnitSystem,
} from "@mapcairn/core";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Announce } from "../../ui/LiveRegion";
import { createLocateSession, type LocateSessionInputs } from "./locateSession";

interface Spoken {
  readonly text: string;
  readonly priority: string | undefined;
}

function setup(
  inputs: Partial<LocateSessionInputs> = {},
  services = createFakeServices(),
) {
  const spoken: Spoken[] = [];
  const announce: Announce = (said, options) => {
    spoken.push({
      text:
        typeof said === "string"
          ? said
          : formatMessage(services.messages, said),
      priority: options?.priority,
    });
  };
  const session = createLocateSession({
    provider: () => services.location,
    announce: () => announce,
    format: () => (said: Message) => formatMessage(services.messages, said),
    units: () => "metric",
    timeoutMs: () => undefined,
    announceErrors: () => true,
    ...inputs,
  });
  return { session, services, spoken };
}

async function flush() {
  await vi.advanceTimersByTimeAsync(0);
}

describe("createLocateSession", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("starts idle and asks the provider for nothing", async () => {
    const { session, services } = setup();
    await flush();
    expect(services.fakes.location.locateCalls).toHaveLength(0);
    expect(session.getSnapshot()).toEqual({
      state: "idle",
      fix: null,
      error: null,
      message: "",
    });
  });

  it("finds a fix, shows it and announces it politely", async () => {
    const { session, services, spoken } = setup();
    session.locate();
    await flush();
    expect(services.fakes.location.locateCalls).toHaveLength(1);
    expect(session.getSnapshot()).toEqual({
      state: "found",
      fix: DEFAULT_FAKE_FIX,
      error: null,
      message: "Location found, accuracy about 25 metres",
    });
    expect(spoken).toEqual([
      {
        text: "Location found, accuracy about 25 metres",
        priority: undefined,
      },
    ]);
  });

  it("asks the catalogue for the fix and for its accuracy, by key and parameters", async () => {
    const { session, services } = setup();
    session.locate();
    await flush();
    expect(services.fakes.messages.calls).toContainEqual({
      key: "units.metre",
      params: { count: 25 },
    });
    expect(services.fakes.messages.calls).toContainEqual({
      key: "announce.locationFound",
      params: { accuracy: "25 metres" },
    });
  });

  it("is locating, with the catalogue's text, while the fix is slow", async () => {
    const { session, services, spoken } = setup();
    const held = services.fakes.location.holdNext();
    session.locate();
    await flush();
    expect(session.getSnapshot()).toMatchObject({
      state: "locating",
      message: "Finding your location...",
    });
    expect(services.fakes.messages.calls).toContainEqual({
      key: "tools.locate.locating",
      params: {},
    });
    expect(spoken).toEqual([]);
    held.resolve(DEFAULT_FAKE_FIX);
    await flush();
    expect(session.getSnapshot().state).toBe("found");
  });

  it("words the accuracy in the units current when the fix arrives", async () => {
    let units: UnitSystem = "metric";
    const { session, services, spoken } = setup({ units: () => units });
    const held = services.fakes.location.holdNext();
    session.locate();
    units = "imperial";
    held.resolve(DEFAULT_FAKE_FIX);
    await flush();
    expect(spoken[0]?.text).toBe("Location found, accuracy about 82 feet");
  });

  it("passes the current timeout and a signal to the provider", async () => {
    let timeout: number | undefined = 5000;
    const { session, services } = setup({ timeoutMs: () => timeout });
    session.locate();
    timeout = 9000;
    session.locate();
    await flush();
    const [first, second] = services.fakes.location.locateCalls;
    expect(first?.timeoutMs).toBe(5000);
    expect(second?.timeoutMs).toBe(9000);
    expect(first?.signal).toBeInstanceOf(AbortSignal);
  });

  it.each([
    ["denied", "Location access is blocked"],
    ["unavailable", "Your location is not available right now"],
    ["timeout", "Finding your location took too long"],
  ] as const)(
    "reports %s and announces it assertively",
    async (kind, start) => {
      const { session, services, spoken } = setup();
      services.fakes.location.failWith(kind);
      session.locate();
      await flush();
      const snapshot = session.getSnapshot();
      expect(snapshot.state).toBe("error");
      expect(snapshot.error).toBe(kind);
      expect(snapshot.fix).toBeNull();
      expect(snapshot.message.startsWith(start)).toBe(true);
      expect(spoken).toEqual([
        { text: snapshot.message, priority: "assertive" },
      ]);
    },
  );

  it("shows but does not announce an error when the app does", async () => {
    const { session, services, spoken } = setup({
      announceErrors: () => false,
    });
    services.fakes.location.failWith("denied");
    session.locate();
    await flush();
    expect(session.getSnapshot().state).toBe("error");
    expect(session.getSnapshot().message).toMatch(/Location access is blocked/);
    expect(spoken).toEqual([]);
  });

  it("announces a fix even when errors are left to the app", async () => {
    const { session, spoken } = setup({ announceErrors: () => false });
    session.locate();
    await flush();
    expect(spoken).toHaveLength(1);
  });

  it("treats an unexpected failure as unavailable", async () => {
    const services = createFakeServices({
      location: {
        supportsWatch: false,
        locate: () => Promise.reject(new Error("boom")),
      },
    });
    const { session } = setup({}, services);
    session.locate();
    await flush();
    expect(session.getSnapshot().error).toBe("unavailable");
  });

  it("keeps an error until cancelled, then goes idle", async () => {
    const { session, services } = setup();
    services.fakes.location.failWith("denied");
    session.locate();
    await flush();
    await vi.advanceTimersByTimeAsync(60_000);
    expect(session.getSnapshot().state).toBe("error");
    session.cancel();
    expect(session.getSnapshot()).toEqual({
      state: "idle",
      fix: null,
      error: null,
      message: "",
    });
  });

  it("recovers from an error on the next request", async () => {
    const { session, services } = setup();
    services.fakes.location.failWith("timeout");
    session.locate();
    await flush();
    services.fakes.location.clearFailure();
    session.locate();
    expect(session.getSnapshot()).toMatchObject({
      state: "locating",
      error: null,
      fix: null,
    });
    await flush();
    expect(session.getSnapshot().state).toBe("found");
  });

  it("clears the last fix while a repeated press is finding the next", async () => {
    const { session, services } = setup();
    session.locate();
    await flush();
    services.fakes.location.holdNext();
    session.locate();
    expect(session.getSnapshot()).toMatchObject({
      state: "locating",
      fix: null,
    });
  });

  it("cancel aborts the request in flight and nothing is announced", async () => {
    const { session, services, spoken } = setup();
    const held = services.fakes.location.holdNext();
    session.locate();
    await flush();
    const signal = services.fakes.location.locateCalls[0]?.signal;
    session.cancel();
    expect(signal?.aborted).toBe(true);
    held.resolve(DEFAULT_FAKE_FIX);
    await flush();
    expect(session.getSnapshot().state).toBe("idle");
    expect(session.getSnapshot().fix).toBeNull();
    expect(spoken).toEqual([]);
  });

  it("a new request aborts the old one and only the new result counts", async () => {
    const { session, services, spoken } = setup();
    const first = services.fakes.location.holdNext();
    const second = services.fakes.location.holdNext();
    session.locate();
    await flush();
    session.locate();
    await flush();
    const [a, b] = services.fakes.location.locateCalls;
    expect(a?.signal?.aborted).toBe(true);
    expect(b?.signal?.aborted).toBe(false);
    const newer = { ...DEFAULT_FAKE_FIX, accuracyMetres: 5 };
    second.resolve(newer);
    await flush();
    first.reject(new LocationError("denied"));
    await flush();
    expect(session.getSnapshot()).toMatchObject({ state: "found", fix: newer });
    expect(spoken.map((entry) => entry.priority)).toEqual([undefined]);
  });

  it("ignores a PortAbortError that is not from its own signal", async () => {
    const services = createFakeServices({
      location: {
        supportsWatch: false,
        locate: () => Promise.reject(new PortAbortError()),
      },
    });
    const { session, spoken } = setup({}, services);
    session.locate();
    await flush();
    expect(session.getSnapshot().state).toBe("locating");
    expect(spoken).toEqual([]);
  });

  it("drops a fix that arrives after cancel from a provider that ignores its signal", async () => {
    let deliver: (fix: typeof DEFAULT_FAKE_FIX) => void = () => undefined;
    const services = createFakeServices({
      location: {
        supportsWatch: false,
        locate: () =>
          new Promise((resolve) => {
            deliver = resolve;
          }),
      },
    });
    const { session, spoken } = setup({}, services);
    session.locate();
    session.cancel();
    deliver(DEFAULT_FAKE_FIX);
    await flush();
    expect(session.getSnapshot().state).toBe("idle");
    expect(spoken).toEqual([]);
  });

  it("drops a failure that arrives after cancel from a provider that ignores its signal", async () => {
    let fail: (failure: unknown) => void = () => undefined;
    const services = createFakeServices({
      location: {
        supportsWatch: false,
        locate: () =>
          new Promise((_resolve, reject) => {
            fail = reject;
          }),
      },
    });
    const { session, spoken } = setup({}, services);
    session.locate();
    session.cancel();
    fail(new LocationError("denied"));
    await flush();
    expect(session.getSnapshot().state).toBe("idle");
    expect(spoken).toEqual([]);
  });

  it("dispose aborts the request in flight and drops its result", async () => {
    const { session, services, spoken } = setup();
    const held = services.fakes.location.holdNext();
    session.locate();
    await flush();
    const signal = services.fakes.location.locateCalls[0]?.signal;
    session.dispose();
    expect(signal?.aborted).toBe(true);
    held.resolve(DEFAULT_FAKE_FIX);
    await flush();
    expect(session.getSnapshot().state).toBe("locating");
    expect(spoken).toEqual([]);
  });

  it("can be used again after dispose", async () => {
    const { session } = setup();
    session.dispose();
    session.locate();
    await flush();
    expect(session.getSnapshot().state).toBe("found");
  });

  describe("subscribe", () => {
    it("tells a listener once for each change and hands out a new snapshot", async () => {
      const { session } = setup();
      const listener = vi.fn();
      session.subscribe(listener);
      const before = session.getSnapshot();
      session.locate();
      expect(listener).toHaveBeenCalledTimes(1);
      await flush();
      expect(listener).toHaveBeenCalledTimes(2);
      expect(session.getSnapshot()).not.toBe(before);
    });

    it("hands out the same snapshot when nothing changed", () => {
      const { session } = setup();
      expect(session.getSnapshot()).toBe(session.getSnapshot());
    });

    it("tells a listener about a cancel and stops after it unsubscribes", async () => {
      const { session, services } = setup();
      const listener = vi.fn();
      const unsubscribe = session.subscribe(listener);
      services.fakes.location.holdNext();
      session.locate();
      session.cancel();
      expect(listener).toHaveBeenCalledTimes(2);
      unsubscribe();
      session.locate();
      expect(listener).toHaveBeenCalledTimes(2);
    });

    it("tells every listener", () => {
      const { session, services } = setup();
      services.fakes.location.holdNext();
      const one = vi.fn();
      const two = vi.fn();
      session.subscribe(one);
      session.subscribe(two);
      session.locate();
      expect(one).toHaveBeenCalledTimes(1);
      expect(two).toHaveBeenCalledTimes(1);
    });
  });
});
