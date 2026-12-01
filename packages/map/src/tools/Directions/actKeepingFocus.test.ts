// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { describe, expect, it, vi } from "vitest";
import { actKeepingFocus } from "./actKeepingFocus";

describe("actKeepingFocus", () => {
  it("runs the action, then puts focus on the control that stays, so it is not lost with the button", () => {
    const order: string[] = [];
    const action = vi.fn(() => order.push("act"));
    const target = { focus: vi.fn(() => order.push("focus")) };
    actKeepingFocus(action, target);
    expect(action).toHaveBeenCalledTimes(1);
    expect(target.focus).toHaveBeenCalledTimes(1);
    expect(order).toEqual(["act", "focus"]);
  });

  it("still runs the action when there is no control to focus yet", () => {
    const action = vi.fn();
    actKeepingFocus(action, null);
    expect(action).toHaveBeenCalledTimes(1);
  });
});
