// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { html, nothing, render } from "lit";
import { afterEach, describe, expect, it } from "vitest";
import { surface } from "../Surface/Surface.css";
import { controlGroup } from "./ControlGroup.css";
import { controlGroupTemplate } from "./controlGroupTemplate";

const hosts: HTMLElement[] = [];

function draw(className?: string): HTMLElement {
  const host = document.createElement("div");
  document.body.append(host);
  hosts.push(host);
  render(
    controlGroupTemplate({
      label: "Zoom",
      chrome: "end-stack-zoom",
      className,
      buttons: html`<button type="button" aria-label="Zoom in"></button>${nothing}<button type="button" aria-label="Zoom out"></button>`,
    }),
    host,
  );
  return host.firstElementChild as HTMLElement;
}

afterEach(() => {
  for (const host of hosts.splice(0)) {
    host.remove();
  }
});

describe("controlGroupTemplate", () => {
  it("is a named group on a floating surface, with its layout hook", () => {
    const group = draw();

    expect(group.getAttribute("role")).toBe("group");
    expect(group.getAttribute("aria-label")).toBe("Zoom");
    expect(group.dataset.chrome).toBe("end-stack-zoom");
    expect(group.className).toBe(
      `${surface({ variant: "floating", radius: "control" })} ${controlGroup}`,
    );
  });

  it("holds its buttons as its own children, which its corner and hairline rules select, and no text", () => {
    const group = draw();

    expect(
      [...group.children].map((child) => child.getAttribute("aria-label")),
    ).toEqual(["Zoom in", "Zoom out"]);
    expect(group.textContent).toBe("");
  });

  it("adds a class after its own", () => {
    expect(draw("extra").className.endsWith(` ${controlGroup} extra`)).toBe(
      true,
    );
  });
});
