// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { afterEach, describe, expect, it, vi } from "vitest";
import { watchKeyboardFocus } from "./mapKeyboardFocus";

const hosts: HTMLElement[] = [];

/** A map host whose focus is keyboard focus (`:focus-visible`) or not. */
function watched(focusVisible: boolean | "unsupported") {
  const host = document.createElement("section");
  const inner = document.createElement("button");
  host.append(inner);
  document.body.append(host);
  hosts.push(host);
  Object.defineProperty(host, "matches", {
    value: (selector: string): boolean => {
      if (focusVisible === "unsupported") {
        throw new SyntaxError(`Unsupported selector ${selector}`);
      }
      return selector === ":focus-visible" ? focusVisible : false;
    },
  });
  const report = vi.fn();
  const stop = watchKeyboardFocus(host, report);
  const send = (event: Event) => {
    host.dispatchEvent(event);
  };
  return { host, inner, report, stop, send };
}

const focusIn = () => new FocusEvent("focusin", { bubbles: true });
const focusOut = (relatedTarget: Element | null) =>
  new FocusEvent("focusout", { bubbles: true, relatedTarget });
const pointerDown = () => new PointerEvent("pointerdown", { bubbles: true });

afterEach(() => {
  for (const host of hosts.splice(0)) {
    host.remove();
  }
});

describe("watchKeyboardFocus", () => {
  it.each([
    [true, true],
    [false, false],
    ["unsupported" as const, true],
  ])(
    "reports focus whose :focus-visible is %s as keyboard focus: %s",
    (focusVisible, keyboard) => {
      const { report, send } = watched(focusVisible);

      send(focusIn());

      expect(report).toHaveBeenLastCalledWith(keyboard);
    },
  );

  it("ends keyboard focus on a pointer press on the map", () => {
    const { report, send } = watched(true);
    send(focusIn());

    send(pointerDown());

    expect(report).toHaveBeenLastCalledWith(false);
  });

  it("keeps it while focus moves within the map, and ends it when focus leaves", () => {
    const { report, send, inner } = watched(true);
    send(focusIn());
    report.mockClear();

    send(focusOut(inner));
    expect(report).not.toHaveBeenCalled();

    send(focusOut(null));
    expect(report).toHaveBeenLastCalledWith(false);
  });

  it("reports nothing once stopped", () => {
    const { report, send, stop } = watched(true);

    stop();
    send(focusIn());
    send(focusOut(null));
    send(pointerDown());

    expect(report).not.toHaveBeenCalled();
  });
});
