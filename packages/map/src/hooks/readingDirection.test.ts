// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { afterEach, describe, expect, it, vi } from "vitest";
import { pageReadingDirection } from "./readingDirection";

const root = document.documentElement;

/** Lets the mutation observer deliver what the test just changed. */
async function settled(): Promise<void> {
  await Promise.resolve();
}

afterEach(() => {
  root.removeAttribute("dir");
  root.removeAttribute("lang");
});

describe("pageReadingDirection.getSnapshot", () => {
  it("is left to right when the page sets no direction", () => {
    expect(pageReadingDirection.getSnapshot()).toBe("ltr");
  });

  it("is right to left when the page sets dir to rtl", () => {
    root.setAttribute("dir", "rtl");

    expect(pageReadingDirection.getSnapshot()).toBe("rtl");
  });

  it("follows dir, not the language, which does not set a direction here", () => {
    root.setAttribute("lang", "ar");
    expect(pageReadingDirection.getSnapshot()).toBe("ltr");

    root.setAttribute("dir", "rtl");
    root.setAttribute("lang", "en");
    expect(pageReadingDirection.getSnapshot()).toBe("rtl");
  });

  it("is left to right for any other value of dir", () => {
    root.setAttribute("dir", "auto");

    expect(pageReadingDirection.getSnapshot()).toBe("ltr");
  });
});

describe("pageReadingDirection.subscribe", () => {
  it("tells the listener when the direction of the page changes", async () => {
    const listener = vi.fn();
    const stop = pageReadingDirection.subscribe(listener);

    root.setAttribute("dir", "rtl");
    await settled();
    root.setAttribute("dir", "ltr");
    await settled();

    expect(listener).toHaveBeenCalledTimes(2);
    stop();
  });

  it("does not tell the listener about another attribute", async () => {
    const listener = vi.fn();
    const stop = pageReadingDirection.subscribe(listener);

    root.setAttribute("dir", "rtl");
    await settled();
    listener.mockClear();
    root.setAttribute("lang", "ar");
    await settled();

    expect(listener).not.toHaveBeenCalled();
    stop();
  });

  it("stops telling the listener once it has unsubscribed", async () => {
    const listener = vi.fn();
    pageReadingDirection.subscribe(listener)();

    root.setAttribute("dir", "rtl");
    await settled();

    expect(listener).not.toHaveBeenCalled();
  });
});
