// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { render } from "lit";
import { afterEach, describe, expect, it } from "vitest";
import { CARET_RIGHT_ICON } from "../../lit/icons.generated";
import { icon as iconClass, mirroredInRtl } from "./Icon.css";
import { type IconTemplateOptions, iconTemplate } from "./iconTemplate";

const hosts: HTMLElement[] = [];

function draw(options: Partial<IconTemplateOptions> = {}): SVGSVGElement {
  const host = document.createElement("div");
  document.body.append(host);
  hosts.push(host);
  render(iconTemplate({ icon: CARET_RIGHT_ICON, ...options }), host);
  return host.querySelector("svg") as SVGSVGElement;
}

describe("iconTemplate", () => {
  afterEach(() => {
    for (const host of hosts.splice(0)) {
      host.remove();
    }
  });

  it("draws the icon's path at the system size, hidden from assistive technology", () => {
    const svg = draw();

    expect(svg.getAttribute("aria-hidden")).toBe("true");
    expect(svg.getAttribute("class")).toBe(iconClass);
    expect(svg.querySelector("path")?.getAttribute("d")).toBe(
      CARET_RIGHT_ICON.path,
    );
  });

  it("flips the icon in a right-to-left page only when asked to", () => {
    expect(draw().getAttribute("class")).not.toContain(mirroredInRtl);
    expect(draw({ mirrorInRtl: true }).getAttribute("class")).toBe(
      `${iconClass} ${mirroredInRtl}`,
    );
  });

  it("adds the caller's class after its own", () => {
    expect(
      draw({ className: "chevron", mirrorInRtl: true }).getAttribute("class"),
    ).toBe(`${iconClass} ${mirroredInRtl} chevron`);
    expect(draw({ className: "chevron" }).getAttribute("class")).toBe(
      `${iconClass} chevron`,
    );
  });
});
