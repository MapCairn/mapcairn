// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { describe, expect, it, vi } from "vitest";
import { Emitter } from "./emitter";

interface Events {
  ping: number;
  done: undefined;
}

describe("Emitter", () => {
  it("delivers payloads to subscribers of that event only", () => {
    const emitter = new Emitter<Events>();
    const ping = vi.fn();
    const done = vi.fn();
    emitter.on("ping", ping);
    emitter.on("done", done);
    emitter.emit("ping", 3);
    expect(ping).toHaveBeenCalledWith(3);
    expect(done).not.toHaveBeenCalled();
  });

  it("stops delivering after unsubscribe", () => {
    const emitter = new Emitter<Events>();
    const ping = vi.fn();
    const off = emitter.on("ping", ping);
    off();
    emitter.emit("ping", 1);
    expect(ping).not.toHaveBeenCalled();
  });

  it("keeps running other handlers when one throws", () => {
    const emitter = new Emitter<Events>();
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const second = vi.fn();
    emitter.on("ping", () => {
      throw new Error("boom");
    });
    emitter.on("ping", second);
    emitter.emit("ping", 1);
    expect(second).toHaveBeenCalledWith(1);
    expect(error).toHaveBeenCalledOnce();
    error.mockRestore();
  });

  it("delivers an emit to the handlers it started with, whatever they do meanwhile", () => {
    const emitter = new Emitter<Events>();
    const late = vi.fn();
    const removed = vi.fn();
    let offRemoved = () => {};
    emitter.on("ping", () => {
      offRemoved();
      emitter.on("ping", late);
    });
    offRemoved = emitter.on("ping", removed);
    emitter.emit("ping", 1);
    expect(removed).toHaveBeenCalledWith(1);
    expect(late).not.toHaveBeenCalled();
    emitter.emit("ping", 2);
    expect(removed).toHaveBeenCalledTimes(1);
    expect(late).toHaveBeenCalledWith(2);
  });

  it("holds a handler subscribed twice once", () => {
    const emitter = new Emitter<Events>();
    const ping = vi.fn();
    emitter.on("ping", ping);
    const off = emitter.on("ping", ping);
    emitter.emit("ping", 1);
    expect(ping).toHaveBeenCalledTimes(1);
    off();
    emitter.emit("ping", 2);
    expect(ping).toHaveBeenCalledTimes(1);
  });

  it("keeps the other handlers when one unsubscribes twice", () => {
    const emitter = new Emitter<Events>();
    const first = vi.fn();
    const second = vi.fn();
    const off = emitter.on("ping", first);
    emitter.on("ping", second);
    off();
    off();
    emitter.emit("ping", 1);
    expect(first).not.toHaveBeenCalled();
    expect(second).toHaveBeenCalledWith(1);
  });

  it("ignores events with no subscribers and clears all handlers", () => {
    const emitter = new Emitter<Events>();
    expect(() => emitter.emit("done", undefined)).not.toThrow();
    const ping = vi.fn();
    emitter.on("ping", ping);
    emitter.clear();
    emitter.emit("ping", 1);
    expect(ping).not.toHaveBeenCalled();
  });
});
