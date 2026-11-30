// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { describe, expect, it, vi } from "vitest";
import { UndoHold } from "./undoHold";

function hold() {
  const holdUndo = vi.fn();
  const releaseUndo = vi.fn();
  return {
    holdUndo,
    releaseUndo,
    undoHold: new UndoHold(holdUndo, releaseUndo),
  };
}

describe("UndoHold", () => {
  it("holds for a mouse over the status, and lets go when it leaves", () => {
    const { holdUndo, releaseUndo, undoHold } = hold();

    undoHold.pointerEnter("mouse");
    undoHold.pointerLeave("mouse");

    expect(holdUndo).toHaveBeenCalledExactlyOnceWith("pointer");
    expect(releaseUndo).toHaveBeenCalledExactlyOnceWith("pointer");
  });

  it("holds for a pen as it does for a mouse", () => {
    const { holdUndo, undoHold } = hold();

    undoHold.pointerEnter("pen");

    expect(holdUndo).toHaveBeenCalledExactlyOnceWith("pointer");
  });

  it("is not held by a tap, which a touch screen reports as the pointer entering, and not released by one", () => {
    const { holdUndo, releaseUndo, undoHold } = hold();

    undoHold.pointerEnter("touch");
    undoHold.pointerLeave("touch");

    expect(holdUndo).not.toHaveBeenCalled();
    expect(releaseUndo).not.toHaveBeenCalled();
  });

  it("holds for keyboard focus inside the status", () => {
    const { holdUndo, undoHold } = hold();

    undoHold.focusIn(true);

    expect(holdUndo).toHaveBeenCalledExactlyOnceWith("focus");
  });

  it("is not held by focus that a click handed on, which has no focus ring", () => {
    const { holdUndo, undoHold } = hold();

    undoHold.focusIn(false);

    expect(holdUndo).not.toHaveBeenCalled();
  });

  it("lets go of focus when it leaves, whatever sort it was", () => {
    const { releaseUndo, undoHold } = hold();

    undoHold.focusOut();

    expect(releaseUndo).toHaveBeenCalledExactlyOnceWith("focus");
  });

  it("lets go of both when the status goes, so a countdown is never held for ever", () => {
    const { releaseUndo, undoHold } = hold();

    undoHold.dispose();

    expect(releaseUndo.mock.calls).toEqual([["pointer"], ["focus"]]);
  });
});
