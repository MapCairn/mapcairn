// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { describe, expect, it, vi } from "vitest";
import type { FocusTargets } from "../../chrome/focusTargets";
import { registerDrawToolbarTargets } from "./drawToolbarTargets";

function recordingTargets() {
  const register = vi.fn<FocusTargets["register"]>();
  const focus: FocusTargets = {
    register,
    restore: vi.fn(),
    element: vi.fn(),
  };
  return { focus, register };
}

describe("registerDrawToolbarTargets", () => {
  it("registers the Shapes button once the toolbar has drawn it", () => {
    const { focus, register } = recordingTargets();
    const shapesButton = document.createElement("button");

    registerDrawToolbarTargets(focus, { shapesButton });

    expect(register).toHaveBeenCalledExactlyOnceWith(
      "draw-shapes",
      shapesButton,
    );
  });

  it("releases the name before the toolbar has drawn a button", () => {
    const { focus, register } = recordingTargets();

    registerDrawToolbarTargets(focus, { shapesButton: null });

    expect(register).toHaveBeenCalledExactlyOnceWith("draw-shapes", null);
  });

  it("releases the name when there is no toolbar", () => {
    const { focus, register } = recordingTargets();

    registerDrawToolbarTargets(focus, null);

    expect(register).toHaveBeenCalledExactlyOnceWith("draw-shapes", null);
  });
});
