// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { afterEach, describe, expect, it, vi } from "vitest";
import { closeOnEscape } from "./closeOnEscape";

function press(target: Element, key: string): void {
  target.dispatchEvent(
    new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true }),
  );
}

/** An element in the page, as a mounted map's is, with a button inside it. */
function mounted() {
  const element = document.body.appendChild(document.createElement("div"));
  const inner = element.appendChild(document.createElement("button"));
  return { element, inner };
}

afterEach(() => {
  document.body.replaceChildren();
});

describe("closeOnEscape", () => {
  it("closes the open surface on Escape from anywhere inside the element", () => {
    const { element, inner } = mounted();
    const controller = { escape: vi.fn() };
    closeOnEscape(element, controller);

    press(inner, "Escape");

    expect(controller.escape).toHaveBeenCalledTimes(1);
  });

  it("leaves an Escape that an input method is handling to it", () => {
    const { element, inner } = mounted();
    const controller = { escape: vi.fn() };
    closeOnEscape(element, controller);

    for (const init of [{ isComposing: true }, { keyCode: 229 }]) {
      inner.dispatchEvent(
        new KeyboardEvent("keydown", { key: "Escape", bubbles: true, ...init }),
      );
    }

    expect(controller.escape).not.toHaveBeenCalled();
  });

  it("closes it too when focus has gone to the page, as after the focused control was removed", () => {
    const { element } = mounted();
    const controller = { escape: vi.fn() };
    closeOnEscape(element, controller);

    press(document.body, "Escape");
    press(document.documentElement, "Escape");

    expect(controller.escape).toHaveBeenCalledTimes(2);
  });

  it("leaves an Escape in another part of the page, or in another map, alone", () => {
    const { element } = mounted();
    const other = mounted();
    const field = document.body.appendChild(document.createElement("input"));
    const controller = { escape: vi.fn() };
    closeOnEscape(element, controller);

    press(field, "Escape");
    press(other.inner, "Escape");

    expect(controller.escape).not.toHaveBeenCalled();
  });

  it("with two maps on the page, an Escape with nothing focused closes only the last one used", () => {
    const a = mounted();
    const b = mounted();
    const controllerA = { escape: vi.fn() };
    const controllerB = { escape: vi.fn() };
    closeOnEscape(a.element, controllerA);
    closeOnEscape(b.element, controllerB);

    a.inner.dispatchEvent(new Event("pointerdown", { bubbles: true }));
    b.inner.dispatchEvent(new Event("pointerdown", { bubbles: true }));

    press(document.body, "Escape");

    expect(controllerB.escape).toHaveBeenCalledTimes(1);
    expect(controllerA.escape).not.toHaveBeenCalled();
  });

  it("ignores other keys, and an Escape a handler has canceled, so a page can keep it", () => {
    const { element } = mounted();
    const controller = { escape: vi.fn() };
    closeOnEscape(element, controller);

    press(element, "Enter");
    // A page's own handler cancels the key before it reaches the listener.
    element.addEventListener("keydown", (event) => event.preventDefault(), {
      capture: true,
    });
    press(element, "Escape");

    expect(controller.escape).not.toHaveBeenCalled();
  });

  it("stops listening when the function it returns is called", () => {
    const { element } = mounted();
    const controller = { escape: vi.fn() };
    const stop = closeOnEscape(element, controller);
    stop();

    press(element, "Escape");
    press(document.body, "Escape");

    expect(controller.escape).not.toHaveBeenCalled();
  });
});
