// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { render } from "lit";
import { afterEach, describe, expect, it, vi } from "vitest";
import { X_ICON } from "../../lit/icons.generated";
import { icon as iconClass } from "../Icon/Icon.css";
import { iconButton, iconSlot } from "./IconButton.css";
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

  it("is 48 px by default and 44 px when compact, in the React button's classes", () => {
    expect(draw().className).toBe(
      iconButton({ size: "control", pressed: false }),
    );
    expect(draw({ size: "compact" }).className).toBe(
      iconButton({ size: "compact", pressed: false }),
    );
    expect(draw({ size: "compact" }).className).not.toBe(draw().className);
  });

  it("carries its test id, and none when it has none", () => {
    expect(draw({ testId: "feature-card-close" }).dataset.testid).toBe(
      "feature-card-close",
    );
    expect(draw().hasAttribute("data-testid")).toBe(false);
  });

  it("calls onClick on a click", () => {
    const onClick = vi.fn();

    draw({ onClick }).click();

    expect(onClick).toHaveBeenCalledOnce();
  });

  it("has no style attribute and no pressed or busy state", () => {
    const target = draw();

    expect(target.hasAttribute("style")).toBe(false);
    expect(target.hasAttribute("aria-pressed")).toBe(false);
    expect(target.hasAttribute("aria-busy")).toBe(false);
  });
});
