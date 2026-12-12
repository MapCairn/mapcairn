// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { createFakeServices, formatMessage, message } from "@mapcairn/core";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { THROTTLE_MS } from "./announcer";
import { announceThrough, createLiveAnnouncer } from "./liveAnnouncer";

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

describe("createLiveAnnouncer", () => {
  it("starts with both regions empty", () => {
    expect(createLiveAnnouncer().getTexts()).toEqual({
      polite: "",
      assertive: "",
    });
  });

  it("puts a message in the region of its priority and tells a subscriber", () => {
    const live = createLiveAnnouncer();
    const heard = vi.fn();
    live.subscribe(heard);

    live.announce("Zoomed in");
    live.announce("Something failed", { priority: "assertive" });

    expect(live.getTexts()).toEqual({
      polite: "Zoomed in",
      assertive: "Something failed",
    });
    expect(heard).toHaveBeenCalledTimes(2);
  });

  it("hands out the same texts until something is said", () => {
    const live = createLiveAnnouncer();
    expect(live.getTexts()).toBe(live.getTexts());
  });

  it("stops telling a subscriber once it has unsubscribed", () => {
    const live = createLiveAnnouncer();
    const heard = vi.fn();
    live.subscribe(heard)();

    live.announce("Zoomed in");

    expect(heard).not.toHaveBeenCalled();
  });

  it("drops what is still waiting when it is disposed", async () => {
    const live = createLiveAnnouncer();
    live.announce("First");
    live.announce("Second");

    live.dispose();
    await vi.advanceTimersByTimeAsync(THROTTLE_MS * 2);

    expect(live.getTexts().polite).toBe("First");
  });
});

describe("holding the announcer while the page is inert", () => {
  it("keeps a polite message back and says it once when released", async () => {
    const live = createLiveAnnouncer();
    const release = live.hold(() => {});

    live.announce("Sample points: 3 shown");
    await vi.advanceTimersByTimeAsync(THROTTLE_MS * 3);
    expect(live.getTexts().polite).toBe("");

    release();
    expect(live.getTexts().polite).toBe("Sample points: 3 shown");
    await vi.advanceTimersByTimeAsync(THROTTLE_MS * 3);
    expect(live.getTexts().polite).toBe("Sample points: 3 shown");
  });

  it("replays what waited with the usual rules: the latest, and every kept message in order", async () => {
    const live = createLiveAnnouncer();
    const heard: string[] = [];
    live.subscribe(() => heard.push(live.getTexts().polite));
    const release = live.hold(() => {});

    live.announce("Loading");
    live.announce("Loaded");
    live.announce("Layer turned on", { keep: true });
    release();
    await vi.advanceTimersByTimeAsync(THROTTLE_MS * 3);

    expect(heard).toEqual(["Loaded", "Layer turned on"]);
  });

  it("hands an assertive message to the sink at once and does not repeat it on release", async () => {
    const live = createLiveAnnouncer();
    const urgent = vi.fn();
    const release = live.hold(urgent);

    live.announce("Could not load", { priority: "assertive" });

    expect(urgent).toHaveBeenCalledExactlyOnceWith("Could not load");
    expect(live.getTexts().assertive).toBe("");
    release();
    await vi.advanceTimersByTimeAsync(THROTTLE_MS * 3);
    expect(live.getTexts().assertive).toBe("");
    expect(urgent).toHaveBeenCalledTimes(1);
  });

  it("says messages straight away again after release, and a second release does nothing", async () => {
    const live = createLiveAnnouncer();
    const release = live.hold(() => {});
    release();
    release();

    live.announce("Zoomed in");
    live.announce("Failed", { priority: "assertive" });

    expect(live.getTexts()).toEqual({
      polite: "Zoomed in",
      assertive: "Failed",
    });
  });
});

describe("announceThrough", () => {
  const { messages: catalogue } = createFakeServices();
  const said: [string, unknown][] = [];
  const say = (text: string, options?: unknown) => {
    said.push([text, options]);
  };

  beforeEach(() => {
    said.length = 0;
  });

  it("passes text on as it is, with its options", () => {
    announceThrough(
      say,
      () => catalogue,
      () => undefined,
    )("Zoomed in", { priority: "assertive" });

    expect(said).toEqual([["Zoomed in", { priority: "assertive" }]]);
  });

  it("words a message with the catalogue current when it is said", () => {
    const announce = announceThrough(
      say,
      () => catalogue,
      () => undefined,
    );

    const locating = message("tools.locate.locating", {});
    announce(locating);

    expect(said[0]?.[0]).toBe(formatMessage(catalogue, locating));
  });

  it("puts what the format makes of the text first, and asks for it each time", () => {
    let label = "Alpha";
    const announce = announceThrough(
      say,
      () => catalogue,
      () => (text) => `${label}: ${text}`,
    );

    announce("One");
    label = "Beta";
    announce("Two");

    expect(said.map(([text]) => text)).toEqual(["Alpha: One", "Beta: Two"]);
  });
});
