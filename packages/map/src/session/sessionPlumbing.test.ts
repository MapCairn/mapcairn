// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { describe, expect, it, vi } from "vitest";
import { createAbortable, createSessionStore } from "./sessionPlumbing";

describe("createSessionStore", () => {
  it("starts on the initial snapshot", () => {
    const initial = { count: 0 };
    expect(createSessionStore(initial).getSnapshot()).toBe(initial);
  });

  it("holds the snapshot it is given and tells every listener", () => {
    const store = createSessionStore({ count: 0 });
    const first = vi.fn();
    const second = vi.fn();
    store.subscribe(first);
    store.subscribe(second);
    const next = { count: 1 };
    store.show(next);
    expect(store.getSnapshot()).toBe(next);
    expect(first).toHaveBeenCalledTimes(1);
    expect(second).toHaveBeenCalledTimes(1);
  });

  it("tells listeners after the snapshot is replaced", () => {
    const store = createSessionStore({ count: 0 });
    const seen: number[] = [];
    store.subscribe(() => seen.push(store.getSnapshot().count));
    store.show({ count: 7 });
    expect(seen).toEqual([7]);
  });

  it("notifies even when the same snapshot is shown again", () => {
    const initial = { count: 0 };
    const store = createSessionStore(initial);
    const listener = vi.fn();
    store.subscribe(listener);
    store.show(initial);
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it("stops telling a listener that unsubscribed", () => {
    const store = createSessionStore(0);
    const listener = vi.fn();
    const stop = store.subscribe(listener);
    stop();
    store.show(1);
    expect(listener).not.toHaveBeenCalled();
  });

  it("walks a copy, so a listener that unsubscribes another still lets it hear this change", () => {
    const store = createSessionStore(0);
    const later = vi.fn();
    let stopLater = () => {};
    store.subscribe(() => stopLater());
    stopLater = store.subscribe(later);
    store.show(1);
    store.show(2);
    expect(later).toHaveBeenCalledTimes(1);
  });

  it("does not tell a listener added during a change until the next one", () => {
    const store = createSessionStore(0);
    const added = vi.fn();
    let done = false;
    store.subscribe(() => {
      if (!done) {
        done = true;
        store.subscribe(added);
      }
    });
    store.show(1);
    expect(added).not.toHaveBeenCalled();
    store.show(2);
    expect(added).toHaveBeenCalledTimes(1);
  });
});

describe("createAbortable", () => {
  it("hands out a live controller", () => {
    expect(createAbortable().next().signal.aborted).toBe(false);
  });

  it("aborts the previous controller when the next is taken", () => {
    const abortable = createAbortable();
    const first = abortable.next();
    const second = abortable.next();
    expect(first.signal.aborted).toBe(true);
    expect(second.signal.aborted).toBe(false);
  });

  it("aborts the current controller", () => {
    const abortable = createAbortable();
    const own = abortable.next();
    abortable.abort();
    expect(own.signal.aborted).toBe(true);
  });

  it("aborts a controller once, and does nothing with none", () => {
    const abortable = createAbortable();
    expect(() => abortable.abort()).not.toThrow();
    const own = abortable.next();
    const onAbort = vi.fn();
    own.signal.addEventListener("abort", onAbort);
    abortable.abort();
    abortable.abort();
    expect(onAbort).toHaveBeenCalledTimes(1);
  });

  it("stays usable after an abort", () => {
    const abortable = createAbortable();
    abortable.next();
    abortable.abort();
    expect(abortable.next().signal.aborted).toBe(false);
  });
});
