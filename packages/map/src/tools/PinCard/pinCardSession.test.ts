// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import {
  announceAddressError,
  announceAddressFound,
  announceAddressNotFound,
  announceCopied,
  createFakeServices,
  type LatLng,
  type SearchResult,
} from "@mapcairn/core";
import { describe, expect, it, vi } from "vitest";
import {
  createPinCardSession,
  type PinCardSnapshot,
  snapshotAt,
} from "./pinCardSession";

const POSITION: LatLng = { lat: -26.204137, lng: 28.047349 };
const MOVED: LatLng = { lat: -33.9, lng: 18.4 };
const ADDRESS: SearchResult = {
  id: "a",
  label: "1 Main Street",
  secondaryLabel: "Johannesburg",
  centre: POSITION,
};

function setup(start: LatLng | null = POSITION) {
  const services = createFakeServices();
  const announce = vi.fn();
  let position: LatLng | null = start;
  const session = createPinCardSession({
    position: () => position,
    search: () => services.search,
    clipboard: () => services.clipboard,
    announce: () => announce,
  });
  return {
    services,
    announce,
    session,
    search: services.fakes.search,
    clipboard: services.fakes.clipboard,
    move: (next: LatLng | null) => {
      position = next;
      session.reset();
    },
  };
}

const settle = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

describe("the pin card session", () => {
  it("starts with nothing looked up and nothing copied, and sends nothing", async () => {
    const { session, search } = setup();
    await settle();
    expect(session.getSnapshot()).toEqual({
      position: POSITION,
      address: { status: "idle" },
      copy: "idle",
    });
    expect(search.reverseCalls).toHaveLength(0);
  });

  describe("looking up the address", () => {
    it("asks the provider once, with the position rounded to four decimals and a signal", async () => {
      const { session, search } = setup();
      search.setReverseResult(ADDRESS);
      session.lookUp();
      await settle();
      expect(search.reverseCalls).toHaveLength(1);
      expect(search.reverseCalls[0]?.position).toEqual({
        lat: -26.2041,
        lng: 28.0473,
      });
      expect(search.reverseCalls[0]?.options?.signal).toBeInstanceOf(
        AbortSignal,
      );
    });

    it("is loading while the answer is pending", () => {
      const { session, search } = setup();
      search.holdNext();
      session.lookUp();
      expect(session.getSnapshot().address).toEqual({ status: "loading" });
    });

    it("joins the label and the secondary label when found", async () => {
      const { session, search } = setup();
      search.setReverseResult(ADDRESS);
      session.lookUp();
      await settle();
      expect(session.getSnapshot().address).toEqual({
        status: "found",
        text: "1 Main Street, Johannesburg",
      });
    });

    it("keeps just the label when there is no secondary label", async () => {
      const { session, search } = setup();
      search.setReverseResult({ ...ADDRESS, secondaryLabel: undefined });
      session.lookUp();
      await settle();
      expect(session.getSnapshot().address).toEqual({
        status: "found",
        text: "1 Main Street",
      });
    });

    it("is none when the provider has no place there", async () => {
      const { session } = setup();
      session.lookUp();
      await settle();
      expect(session.getSnapshot().address).toEqual({ status: "none" });
    });

    it("is an error, said at once and assertively, when the lookup fails", async () => {
      const { session, search, announce } = setup();
      search.failWith("offline");
      session.lookUp();
      await settle();
      expect(session.getSnapshot().address).toEqual({ status: "error" });
      expect(announce).toHaveBeenCalledExactlyOnceWith(announceAddressError(), {
        priority: "assertive",
      });
    });

    it("tries again from an error with the same rounded position", async () => {
      const { session, search } = setup();
      search.failWith("failed");
      session.lookUp();
      await settle();
      search.clearFailure();
      search.setReverseResult(ADDRESS);
      session.lookUp();
      await settle();
      expect(search.reverseCalls).toHaveLength(2);
      expect(search.reverseCalls[1]?.position).toEqual({
        lat: -26.2041,
        lng: 28.0473,
      });
      expect(session.getSnapshot().address.status).toBe("found");
    });

    it("aborts the lookup in flight when asked again, and shows only the newer answer", async () => {
      const { session, search } = setup();
      const first = search.holdNext();
      session.lookUp();
      const signal = search.reverseCalls[0]?.options?.signal;
      search.setReverseResult(ADDRESS);
      session.lookUp();
      await settle();
      first.resolve([{ ...ADDRESS, label: "Old" }]);
      await settle();
      expect(signal?.aborted).toBe(true);
      expect(session.getSnapshot().address).toEqual({
        status: "found",
        text: "1 Main Street, Johannesburg",
      });
    });

    it("looks up nothing while there is no pin", async () => {
      const { session, search } = setup(null);
      session.lookUp();
      await settle();
      expect(search.reverseCalls).toHaveLength(0);
      expect(session.getSnapshot().address).toEqual({ status: "idle" });
    });

    it("reads the provider when asked, so a new one is used without a new session", async () => {
      const first = createFakeServices();
      const second = createFakeServices();
      let current = first;
      const session = createPinCardSession({
        position: () => POSITION,
        search: () => current.search,
        clipboard: () => current.clipboard,
        announce: () => vi.fn(),
      });
      current = second;
      session.lookUp();
      await settle();
      expect(first.fakes.search.reverseCalls).toHaveLength(0);
      expect(second.fakes.search.reverseCalls).toHaveLength(1);
    });
  });

  describe("telling the person where the address went", () => {
    const FOUND = { status: "found", text: "Here" } as const;

    it("says nothing when focus moved to the address", () => {
      const { session, announce } = setup();
      session.addressShown(FOUND, true);
      expect(announce).not.toHaveBeenCalled();
    });

    it("announces the address the card drew, politely, when focus did not move to it", () => {
      const { session, announce } = setup();
      session.addressShown(FOUND, false);
      expect(announce).toHaveBeenCalledExactlyOnceWith(
        announceAddressFound("Here"),
        { priority: "polite" },
      );
    });

    it("announces that there is none, politely, when focus did not move", () => {
      const { session, announce } = setup();
      session.addressShown({ status: "none" }, false);
      expect(announce).toHaveBeenCalledExactlyOnceWith(
        announceAddressNotFound(),
        { priority: "polite" },
      );
    });

    it("says what the card drew, not what the session holds now", async () => {
      const { session, announce, search } = setup();
      search.setReverseResult(ADDRESS);
      session.lookUp();
      await settle();
      session.addressShown(FOUND, false);
      expect(announce).toHaveBeenCalledExactlyOnceWith(
        announceAddressFound("Here"),
        { priority: "polite" },
      );
    });

    it.each([
      ["idle", { status: "idle" }],
      ["loading", { status: "loading" }],
      ["error", { status: "error" }],
    ] as const)("says nothing for a %s state", (_name, state) => {
      const { session, announce } = setup();
      session.addressShown(state, false);
      expect(announce).not.toHaveBeenCalled();
    });
  });

  describe("copying the coordinates", () => {
    it("writes the formatted coordinates and says so", async () => {
      const { session, clipboard, announce } = setup();
      await session.copy();
      expect(clipboard.written).toEqual(["-26.20414, 28.04735"]);
      expect(session.getSnapshot().copy).toBe("copied");
      expect(announce).toHaveBeenCalledExactlyOnceWith(announceCopied(true), {
        priority: "polite",
      });
    });

    it("says it could not copy, assertively, when the clipboard refuses", async () => {
      const { session, clipboard, announce } = setup();
      clipboard.failWith("denied");
      await session.copy();
      expect(session.getSnapshot().copy).toBe("failed");
      expect(announce).toHaveBeenCalledExactlyOnceWith(announceCopied(false), {
        priority: "assertive",
      });
    });

    it("replaces a failure with a success after a later copy", async () => {
      const { session, clipboard } = setup();
      clipboard.failWith("failed");
      await session.copy();
      clipboard.succeed();
      await session.copy();
      expect(session.getSnapshot().copy).toBe("copied");
    });

    it("copies nothing while there is no pin", async () => {
      const { session, clipboard, announce } = setup(null);
      await session.copy();
      expect(clipboard.written).toEqual([]);
      expect(announce).not.toHaveBeenCalled();
    });

    function slowClipboard() {
      const context = setup();
      let finish: (value: { ok: true }) => void = () => undefined;
      context.services.clipboard.writeText = () =>
        new Promise((resolve) => {
          finish = resolve;
        });
      return { ...context, finish: () => finish({ ok: true }) };
    }

    it("ignores a copy that finishes after the pin moved", async () => {
      const { session, move, finish, announce } = slowClipboard();
      const pending = session.copy();
      move(MOVED);
      finish();
      await pending;
      expect(session.getSnapshot().copy).toBe("idle");
      expect(announce).not.toHaveBeenCalled();
    });

    it("ignores a copy that finishes after the pin was cleared and dropped again at the same place", async () => {
      const { session, move, finish, announce } = slowClipboard();
      const pending = session.copy();
      move(null);
      move(POSITION);
      finish();
      await pending;
      expect(session.getSnapshot().copy).toBe("idle");
      expect(announce).not.toHaveBeenCalled();
    });

    it("ignores a copy that finishes after the session was disposed", async () => {
      const { session, finish, announce } = slowClipboard();
      const pending = session.copy();
      session.dispose();
      finish();
      await pending;
      expect(announce).not.toHaveBeenCalled();
    });
  });

  describe("when the pin moves, is cleared or the session ends", () => {
    it("forgets a found address and a copy when the pin moves, and looks up nothing", async () => {
      const { session, search, move } = setup();
      search.setReverseResult(ADDRESS);
      session.lookUp();
      await settle();
      await session.copy();
      move(MOVED);
      expect(session.getSnapshot()).toEqual({
        position: MOVED,
        address: { status: "idle" },
        copy: "idle",
      });
      await settle();
      expect(search.reverseCalls).toHaveLength(1);
    });

    it("forgets an error when the pin moves", async () => {
      const { session, search, move } = setup();
      search.failWith("failed");
      session.lookUp();
      await settle();
      move(MOVED);
      expect(session.getSnapshot().address).toEqual({ status: "idle" });
    });

    it("aborts the lookup in flight when the pin moves, and never shows its late answer", async () => {
      const { session, search, move, announce } = setup();
      const held = search.holdNext();
      session.lookUp();
      const signal = search.reverseCalls[0]?.options?.signal;
      move(MOVED);
      held.resolve([{ ...ADDRESS, label: "Old" }]);
      await settle();
      expect(signal?.aborted).toBe(true);
      expect(session.getSnapshot().address).toEqual({ status: "idle" });
      expect(announce).not.toHaveBeenCalled();
    });

    it("forgets everything when the pin is cleared and dropped again at the same place", async () => {
      const { session, search, move } = setup();
      search.setReverseResult(ADDRESS);
      session.lookUp();
      await settle();
      await session.copy();
      move(null);
      move(POSITION);
      expect(session.getSnapshot()).toEqual({
        position: POSITION,
        address: { status: "idle" },
        copy: "idle",
      });
    });

    it("keeps the same snapshot when there is nothing to forget", () => {
      const { session } = setup();
      const before = session.getSnapshot();
      session.reset();
      expect(session.getSnapshot()).toBe(before);
    });

    it("aborts the lookup and says nothing more once disposed", async () => {
      const { session, search, announce } = setup();
      const held = search.holdNext();
      session.lookUp();
      const signal = search.reverseCalls[0]?.options?.signal;
      session.dispose();
      held.reject(new Error("late"));
      await settle();
      expect(signal?.aborted).toBe(true);
      expect(announce).not.toHaveBeenCalled();
    });
  });

  describe("subscribing", () => {
    it("calls a listener after each change until it stops", async () => {
      const { session, search } = setup();
      const listener = vi.fn();
      const stop = session.subscribe(listener);
      search.holdNext();
      session.lookUp();
      expect(listener).toHaveBeenCalledTimes(1);
      stop();
      session.reset();
      expect(listener).toHaveBeenCalledTimes(1);
    });
  });
});

describe("snapshotAt", () => {
  const snapshot: PinCardSnapshot = {
    position: POSITION,
    address: { status: "found", text: "Here" },
    copy: "copied",
  };

  it("is the snapshot for the position it was made for", () => {
    expect(snapshotAt(snapshot, { ...POSITION })).toBe(snapshot);
  });

  it("is idle for another position, so a render before the reset never shows a stale answer", () => {
    expect(snapshotAt(snapshot, MOVED)).toEqual({
      position: MOVED,
      address: { status: "idle" },
      copy: "idle",
    });
  });
});
