// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { describe, expect, it, vi } from "vitest";
import { hasVisibleContent, watchContent } from "./brandContent";

describe("hasVisibleContent", () => {
  it("is true for an element or for text that is not only white space", () => {
    const withElement = document.createElement("div");
    withElement.append(document.createElement("svg"));
    const withText = document.createElement("div");
    withText.textContent = " Atlas ";
    expect(hasVisibleContent(withElement)).toBe(true);
    expect(hasVisibleContent(withText)).toBe(true);
  });

  it("is false for nothing, white space and comments", () => {
    const empty = document.createElement("div");
    const blank = document.createElement("div");
    blank.append(" \n ", document.createComment("logo"));
    expect(hasVisibleContent(empty)).toBe(false);
    expect(hasVisibleContent(blank)).toBe(false);
  });
});

describe("watchContent", () => {
  it("tells of what is added deep inside, until it is stopped", async () => {
    const node = document.createElement("div");
    const inner = document.createElement("span");
    node.append(inner);
    const notify = vi.fn();
    const stop = watchContent(node, notify);
    inner.append("text");
    await Promise.resolve();
    expect(notify).toHaveBeenCalledOnce();
    stop();
    inner.append("more");
    await Promise.resolve();
    expect(notify).toHaveBeenCalledOnce();
  });
});
