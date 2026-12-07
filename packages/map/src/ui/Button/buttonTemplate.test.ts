// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { html, render } from "lit";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  CIRCLE_NOTCH_ICON,
  DOWNLOAD_SIMPLE_ICON,
} from "../../lit/icons.generated";
import { icon, mirroredInRtl, spinning } from "../Icon/Icon.css";
import { button } from "./Button.css";
import { type ButtonTemplateOptions, buttonTemplate } from "./buttonTemplate";

const hosts: HTMLElement[] = [];

function draw(options: Partial<ButtonTemplateOptions> = {}): HTMLButtonElement {
  const host = document.createElement("div");
  document.body.append(host);
  hosts.push(host);
  render(
    buttonTemplate({
      variant: "secondary",
      label: "Save image",
      onClick: () => {},
      ...options,
    }),
    host,
  );
  return host.querySelector("button") as HTMLButtonElement;
}

const pathOf = (target: HTMLButtonElement) =>
  target.querySelector("svg path")?.getAttribute("d");

describe("buttonTemplate", () => {
  afterEach(() => {
    for (const host of hosts.splice(0)) {
      host.remove();
    }
  });

  it("is a button of its type that never submits, named by its label", () => {
    const target = draw();

    expect(target.getAttribute("type")).toBe("button");
    expect(target.className).toBe(button({ variant: "secondary" }));
    expect(target.textContent?.trim()).toBe("Save image");
    expect(target.hasAttribute("aria-busy")).toBe(false);
    expect(target.hasAttribute("aria-disabled")).toBe(false);
    expect(target.querySelector("svg")).toBeNull();
    expect(target.hasAttribute("data-testid")).toBe(false);
  });

  it("carries a test id when it has one", () => {
    expect(draw({ testId: "save-image-button" }).dataset.testid).toBe(
      "save-image-button",
    );
  });

  it("names the control focus returns to, when it has one", () => {
    expect(draw({ focusTarget: "draw-shapes" }).dataset.focusTarget).toBe(
      "draw-shapes",
    );
    expect(draw().hasAttribute("data-focus-target")).toBe(false);
  });

  it("is described by the element it names, and by none when it names none", () => {
    expect(
      draw({ describedBy: "note-1" }).getAttribute("aria-describedby"),
    ).toBe("note-1");
    expect(draw().hasAttribute("aria-describedby")).toBe(false);
  });

  it("calls the action once for each click", () => {
    const onClick = vi.fn();
    const target = draw({ onClick });

    target.click();
    target.click();

    expect(onClick).toHaveBeenCalledTimes(2);
  });

  it("does not call the action while disabled, and says so with aria-disabled, staying focusable", () => {
    const onClick = vi.fn();
    const target = draw({ onClick, disabled: true });

    target.click();
    target.focus();

    expect(onClick).not.toHaveBeenCalled();
    expect(target.getAttribute("aria-disabled")).toBe("true");
    expect(target.hasAttribute("disabled")).toBe(false);
    expect(document.activeElement).toBe(target);
  });

  it("leaves the tab order while disabled, and keeps focus it already had", () => {
    const target = draw({ disabled: true });

    expect(target.tabIndex).toBe(-1);
    expect(draw({ disabled: false }).hasAttribute("tabindex")).toBe(false);
    target.focus();
    expect(document.activeElement).toBe(target);
  });

  it("does not call the action while busy, and says so with aria-busy", () => {
    const onClick = vi.fn();
    const target = draw({ onClick, busy: true });

    target.click();

    expect(onClick).not.toHaveBeenCalled();
    expect(target.getAttribute("aria-busy")).toBe("true");
    expect(target.hasAttribute("aria-disabled")).toBe(false);
  });

  it("calls the action when neither disabled nor busy is set", () => {
    const onClick = vi.fn();

    draw({ onClick, disabled: false, busy: false }).click();

    expect(onClick).toHaveBeenCalledOnce();
  });

  it("draws its icon before the label, hidden from assistive technology", () => {
    const target = draw({ icon: DOWNLOAD_SIMPLE_ICON });

    const svg = target.querySelector("svg");
    expect(pathOf(target)).toBe(DOWNLOAD_SIMPLE_ICON.path);
    expect(svg?.getAttribute("aria-hidden")).toBe("true");
    expect(svg?.getAttribute("class")).toBe(icon);
    expect(target.firstElementChild).toBe(svg);
  });

  it("swaps its icon for a spinning loader while busy, and keeps the label", () => {
    const target = draw({ icon: DOWNLOAD_SIMPLE_ICON, busy: true });

    expect(pathOf(target)).toBe(CIRCLE_NOTCH_ICON.path);
    expect(target.querySelector("svg")?.getAttribute("class")).toBe(
      `${icon} ${spinning}`,
    );
    expect(target.textContent?.trim()).toBe("Save image");
  });

  it("flips its icon in right-to-left text only when asked", () => {
    expect(
      draw({ icon: DOWNLOAD_SIMPLE_ICON, mirrorInRtl: true })
        .querySelector("svg")
        ?.getAttribute("class"),
    ).toBe(`${icon} ${mirroredInRtl}`);
    expect(
      draw({ icon: DOWNLOAD_SIMPLE_ICON })
        .querySelector("svg")
        ?.getAttribute("class"),
    ).toBe(icon);
    expect(
      draw({ icon: DOWNLOAD_SIMPLE_ICON, mirrorInRtl: true, busy: true })
        .querySelector("svg")
        ?.getAttribute("class"),
    ).toBe(`${icon} ${spinning} ${mirroredInRtl}`);
  });

  it("adds a class after its own, and nothing when it has none", () => {
    expect(draw({ className: "extra" }).className).toBe(
      `${button({ variant: "secondary" })} extra`,
    );
    expect(draw().className).toBe(button({ variant: "secondary" }));
  });

  it("is named by its own label when it is given one, which the visible text begins", () => {
    const target = draw({ label: "Undo", ariaLabel: "Undo turning off 3" });

    expect(target.getAttribute("aria-label")).toBe("Undo turning off 3");
    expect(target.textContent).toBe("Undo");
    expect(draw().hasAttribute("aria-label")).toBe(false);
  });

  it("draws a label that is a template, so a part of it can have its own class", () => {
    const target = draw({
      label: html`Turn off all<span class="count">3 on</span>`,
    });

    expect(target.textContent).toBe("Turn off all3 on");
    expect(target.querySelector(".count")?.textContent).toBe("3 on");
  });

  it("says whether it is pressed, both ways, only when it is told", () => {
    expect(draw({ pressed: true }).getAttribute("aria-pressed")).toBe("true");
    expect(draw({ pressed: false }).getAttribute("aria-pressed")).toBe("false");
    expect(draw().hasAttribute("aria-pressed")).toBe(false);
  });

  it("draws a loader while busy even when it had no icon", () => {
    expect(pathOf(draw({ busy: true }))).toBe(CIRCLE_NOTCH_ICON.path);
  });
});
