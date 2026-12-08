// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { afterEach, describe, expect, it, vi } from "vitest";
import { createFocusTargets } from "./focusTargets";

function button(): HTMLButtonElement {
  const element = document.createElement("button");
  document.body.append(element);
  return element;
}

afterEach(() => {
  document.body.replaceChildren();
});

describe("focus targets", () => {
  it("focuses the control that was registered under a name", () => {
    const focusMap = vi.fn();
    const targets = createFocusTargets(focusMap);
    const opener = button();
    targets.register("map-options", opener);
    targets.restore("map-options");
    expect(document.activeElement).toBe(opener);
    expect(focusMap).not.toHaveBeenCalled();
  });

  it("focuses the map when there is no name, no control or the control has left the page", () => {
    const focusMap = vi.fn();
    const targets = createFocusTargets(focusMap);
    const opener = button();
    targets.register("settings", opener);

    targets.restore(null);
    targets.restore("search");
    opener.remove();
    targets.restore("settings");
    expect(focusMap).toHaveBeenCalledTimes(3);
  });

  it("forgets a control that is released", () => {
    const focusMap = vi.fn();
    const targets = createFocusTargets(focusMap);
    const opener = button();
    targets.register("draw", opener);
    targets.register("draw", null);
    targets.restore("draw");
    expect(focusMap).toHaveBeenCalledTimes(1);
    expect(targets.element("draw")).toBeNull();
  });

  it("gives the control in the page, and nothing for one that has gone", () => {
    const targets = createFocusTargets(() => {});
    const opener = button();
    targets.register("directions", opener);
    expect(targets.element("directions")).toBe(opener);
    opener.remove();
    expect(targets.element("directions")).toBeNull();
  });

  it("keeps the last control registered under a name", () => {
    const targets = createFocusTargets(() => {});
    const first = button();
    const second = button();
    targets.register("directions", first);
    targets.register("directions", second);
    expect(targets.element("directions")).toBe(second);
  });

  it("asks for the map's focus function as it is needed, so a new one is used", () => {
    let current = vi.fn();
    const targets = createFocusTargets(() => current());
    const next = vi.fn();
    current = next;
    targets.restore(null);
    expect(next).toHaveBeenCalledTimes(1);
  });

  it("hands out functions that work on their own", () => {
    const focusMap = vi.fn();
    const { restore, register } = createFocusTargets(focusMap);
    const opener = button();
    register("search", opener);
    restore("search");
    expect(document.activeElement).toBe(opener);
  });
});
