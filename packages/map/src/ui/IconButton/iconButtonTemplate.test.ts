// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { render } from "lit";
import { afterEach, describe, expect, it, vi } from "vitest";
import { TRASH_ICON } from "../../lit/icons.generated";
import { icon, mirroredInRtl } from "../Icon/Icon.css";
import { iconButton } from "./IconButton.css";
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
      label: "Clear points",
      icon: TRASH_ICON,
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

  it("is a button of its type that never submits, named by its label, with a hidden icon", () => {
    const target = draw();

    expect(target.getAttribute("type")).toBe("button");
    expect(target.className).toBe(iconButton({ size: "control" }));
    expect(target.getAttribute("aria-label")).toBe("Clear points");
    expect(target.textContent?.trim()).toBe("");
    const glyph = target.querySelector("svg");
    expect(glyph?.getAttribute("aria-hidden")).toBe("true");
    expect(glyph?.getAttribute("class")).toContain(icon);
    expect(glyph?.querySelector("path")?.getAttribute("d")).toBe(
      TRASH_ICON.path,
    );
    expect(target.hasAttribute("aria-disabled")).toBe(false);
    expect(target.hasAttribute("data-testid")).toBe(false);
  });

  it("calls onClick on a click", () => {
    const onClick = vi.fn();
    draw({ onClick }).click();

    expect(onClick).toHaveBeenCalledTimes(1);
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
  });

  it("carries the test id when given one", () => {
    expect(draw({ testId: "measure-undo" }).dataset.testid).toBe(
      "measure-undo",
    );
  });

  it("flips its icon in a right-to-left page only when asked to", () => {
    expect(draw().querySelector("svg")?.getAttribute("class")).not.toContain(
      mirroredInRtl,
    );
    expect(
      draw({ mirrorInRtl: true }).querySelector("svg")?.getAttribute("class"),
    ).toContain(mirroredInRtl);
  });
});
