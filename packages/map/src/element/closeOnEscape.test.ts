// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { describe, expect, it, vi } from "vitest";
import { closeOnEscape } from "./closeOnEscape";

function press(target: Element, key: string): void {
  target.dispatchEvent(
    new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true }),
  );
}

describe("closeOnEscape", () => {
  it("closes the open surface on Escape from anywhere inside the element", () => {
    const element = document.createElement("div");
    const inner = element.appendChild(document.createElement("button"));
    const controller = { escape: vi.fn() };
    closeOnEscape(element, controller);

    press(inner, "Escape");

    expect(controller.escape).toHaveBeenCalledTimes(1);
  });

  it("ignores other keys, and an Escape a handler has cancelled, so a page can keep it", () => {
    const element = document.createElement("div");
    const controller = { escape: vi.fn() };
    closeOnEscape(element, controller);

    press(element, "Enter");
    // A page's own handler cancels the key before it reaches the element's listener.
    element.addEventListener("keydown", (event) => event.preventDefault(), {
      capture: true,
    });
    press(element, "Escape");

    expect(controller.escape).not.toHaveBeenCalled();
  });

  it("stops listening when the function it returns is called", () => {
    const element = document.createElement("div");
    const controller = { escape: vi.fn() };
    const stop = closeOnEscape(element, controller);
    stop();

    press(element, "Escape");

    expect(controller.escape).not.toHaveBeenCalled();
  });
});
