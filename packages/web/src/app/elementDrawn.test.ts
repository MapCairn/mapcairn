// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { describe, expect, it, vi } from "vitest";
import { hasMapRegion, whenDrawn } from "./elementDrawn";

function region(): HTMLElement {
  const node = document.createElement("section");
  node.setAttribute("data-map-host", "");
  return node;
}

describe("whenDrawn", () => {
  it("says nothing while the element holds no map region, and once when one arrives deep inside it", async () => {
    const element = document.createElement("div");
    const onDrawn = vi.fn();
    whenDrawn(element, onDrawn);

    element.append(document.createElement("div"));
    await Promise.resolve();
    expect(onDrawn).not.toHaveBeenCalled();

    const wrapper = document.createElement("div");
    element.append(wrapper);
    wrapper.append(region());
    await vi.waitFor(() => expect(onDrawn).toHaveBeenCalledTimes(1));

    wrapper.append(region());
    await Promise.resolve();
    expect(onDrawn).toHaveBeenCalledTimes(1);
  });

  it("knows a region that is already there, which whenDrawn leaves to its caller", async () => {
    const element = document.createElement("div");
    expect(hasMapRegion(element)).toBe(false);
    element.append(region());
    const onDrawn = vi.fn();

    whenDrawn(element, onDrawn);
    await Promise.resolve();

    expect(hasMapRegion(element)).toBe(true);
    expect(onDrawn).not.toHaveBeenCalled();
  });

  it("says nothing after it is stopped", async () => {
    const element = document.createElement("div");
    const onDrawn = vi.fn();
    const stop = whenDrawn(element, onDrawn);

    stop();
    element.append(region());
    await Promise.resolve();

    expect(onDrawn).not.toHaveBeenCalled();
  });
});
