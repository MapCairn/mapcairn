// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { describe, expect, it, vi } from "vitest";
import { removeStopKeepingFocus } from "./stopFocus";

describe("removeStopKeepingFocus", () => {
  it("removes the stop, then puts focus on the Stops heading, so it is not lost with the button", () => {
    const order: string[] = [];
    const removeStop = vi.fn(() => order.push("remove"));
    const heading = { focus: vi.fn(() => order.push("focus")) };
    removeStopKeepingFocus(removeStop, "stop-2", heading);
    expect(removeStop).toHaveBeenCalledExactlyOnceWith("stop-2");
    expect(heading.focus).toHaveBeenCalledTimes(1);
    expect(order).toEqual(["remove", "focus"]);
  });

  it("still removes the stop before the heading is drawn", () => {
    const removeStop = vi.fn();
    removeStopKeepingFocus(removeStop, "stop-1", null);
    expect(removeStop).toHaveBeenCalledExactlyOnceWith("stop-1");
  });
});
