// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { render } from "lit";
import { afterEach, describe, expect, it, vi } from "vitest";
import { CIRCLE_NOTCH_ICON, X_ICON } from "../../lit/icons.generated";
import { icon as iconClass, mirroredInRtl, spinning } from "../Icon/Icon.css";
import { iconButton, iconSlot, pressedBar } from "./IconButton.css";
import {
  type IconButtonTemplateOptions,
  iconButtonTemplate,
} from "./iconButtonTemplate";

const hosts: HTMLElement[] = [];

function draw(
  options: Partial<IconButtonTemplateOptions> = {},
): HTMLButtonElement {
  const host = document.createElement("div");
  document.body.append(host);
  hosts.push(host);
  render(
    iconButtonTemplate({
      label: "Close card",
      icon: X_ICON,
      onClick: () => {},
      ...options,
    }),
    host,
  );
  return host.querySelector("button") as HTMLButtonElement;
}

describe("iconButtonTemplate", () => {
  afterEach(() => {
    for (const host of hosts.splice(0)) {
      host.remove();
    }
  });

  it("is a button of its type that never submits, named by its label, drawing only the icon", () => {
    const target = draw();

    expect(target.getAttribute("type")).toBe("button");
    expect(target.getAttribute("aria-label")).toBe("Close card");
    expect(target.textContent?.trim()).toBe("");
    const svg = target.querySelector("svg");
    expect(svg?.getAttribute("aria-hidden")).toBe("true");
    expect(svg?.getAttribute("class")).toBe(`${iconClass} ${iconSlot}`);
    expect(svg?.querySelector("path")?.getAttribute("d")).toBe(X_ICON.path);
  });

  it("is the compact size, 44 px, in its classes", () => {
    expect(draw().className).toBe(
      iconButton({ size: "compact", pressed: false }),
    );
  });

  it("carries its test id, and none when it has none", () => {
    expect(draw({ testId: "feature-card-close" }).dataset.testid).toBe(
      "feature-card-close",
    );
    expect(draw().hasAttribute("data-testid")).toBe(false);
  });

  it("names the control focus can come back to with data-focus-target, and has none by default", () => {
    expect(draw({ focusTarget: "draw-shapes" }).dataset.focusTarget).toBe(
      "draw-shapes",
    );
    expect(draw().hasAttribute("data-focus-target")).toBe(false);
  });

  it("calls onClick on a click", () => {
    const onClick = vi.fn();

    draw({ onClick }).click();

    expect(onClick).toHaveBeenCalledOnce();
  });

  it("does not act on pointer down or key down, only on the click a press ends in", () => {
    const onClick = vi.fn();
    const target = draw({ onClick });

    target.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true }));
    target.dispatchEvent(new MouseEvent("mousedown", { bubbles: true }));

    expect(onClick).not.toHaveBeenCalled();
  });

  it("is the control size, 48 px, when asked", () => {
    expect(draw({ size: "control" }).className).toBe(
      iconButton({ size: "control", pressed: false }),
    );
  });

  it("is aria-disabled and does nothing on a click when disabled, and stays focusable", () => {
    const onClick = vi.fn();
    const target = draw({ onClick, disabled: true });

    target.click();
    target.focus();

    expect(target.getAttribute("aria-disabled")).toBe("true");
    expect(target.hasAttribute("disabled")).toBe(false);
    expect(onClick).not.toHaveBeenCalled();
    expect(document.activeElement).toBe(target);
    expect(draw().hasAttribute("aria-disabled")).toBe(false);
  });

  it("flips its icon in a right-to-left page only when asked to", () => {
    expect(draw().querySelector("svg")?.getAttribute("class")).not.toContain(
      mirroredInRtl,
    );
    expect(
      draw({ mirrorInRtl: true }).querySelector("svg")?.getAttribute("class"),
    ).toBe(`${iconClass} ${iconSlot} ${mirroredInRtl}`);
  });

  it("does nothing on a click while busy, says so with aria-busy and swaps its icon for a spinning loader", () => {
    const onClick = vi.fn();
    const target = draw({ onClick, busy: true });

    target.click();

    expect(onClick).not.toHaveBeenCalled();
    expect(target.getAttribute("aria-busy")).toBe("true");
    expect(target.hasAttribute("aria-disabled")).toBe(false);
    const svg = target.querySelector("svg");
    expect(svg?.querySelector("path")?.getAttribute("d")).toBe(
      CIRCLE_NOTCH_ICON.path,
    );
    expect(svg?.getAttribute("class")).toBe(
      `${iconClass} ${iconSlot} ${spinning}`,
    );
  });

  it("calls the action when neither disabled nor busy is set", () => {
    const onClick = vi.fn();

    draw({ onClick, disabled: false, busy: false }).click();

    expect(onClick).toHaveBeenCalledOnce();
  });

  it("has no style attribute and no pressed or busy state by default", () => {
    const target = draw();

    expect(target.hasAttribute("style")).toBe(false);
    expect(target.hasAttribute("aria-pressed")).toBe(false);
    expect(target.hasAttribute("aria-busy")).toBe(false);
    expect(target.hasAttribute("aria-expanded")).toBe(false);
    expect(target.hasAttribute("aria-controls")).toBe(false);
  });

  it("names the element that describes it, only when given one", () => {
    expect(draw().hasAttribute("aria-describedby")).toBe(false);
    expect(
      draw({ describedBy: "reason-1" }).getAttribute("aria-describedby"),
    ).toBe("reason-1");
  });

  it.each([true, false])(
    "says whether what it opens is open (%s), and what that is",
    (expanded) => {
      const target = draw({ expanded, controls: "credits-1" });

      expect(target.getAttribute("aria-expanded")).toBe(String(expanded));
      expect(target.getAttribute("aria-controls")).toBe("credits-1");
    },
  );

  it.each([true, false])(
    "is a toggle when told whether it is pressed (%s)",
    (pressed) => {
      const target = draw({ pressed });

      expect(target.getAttribute("aria-pressed")).toBe(String(pressed));
      expect(target.className).toBe(iconButton({ size: "compact", pressed }));
      const bar = target.querySelector(`.${pressedBar}`);
      expect(bar !== null).toBe(pressed);
      expect(bar?.getAttribute("aria-hidden") ?? "true").toBe("true");
      expect(target.textContent).toBe("");
    },
  );

  it("adds a class after the recipe's, to override it", () => {
    const target = draw({ className: "on-map" });

    expect(target.className).toBe(
      `${iconButton({ size: "compact", pressed: false })} on-map`,
    );
  });
});
