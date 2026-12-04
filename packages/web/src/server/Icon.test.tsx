/** @jsxImportSource hono/jsx */
// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { describe, expect, it } from "vitest";
import { icon } from "../parts/Icon/Icon.css";
import { Icon, type IconName } from "./Icon";
import { renderFragment } from "./render";

const NAMES: readonly IconName[] = [
  "arrowClockwise",
  "caretDown",
  "check",
  "copy",
  "heartSolid",
  "x",
];

/** The icon as an element of the test's document. */
async function draw(
  name: IconName,
  className?: string,
): Promise<SVGSVGElement> {
  const container = document.createElement("div");
  container.innerHTML = await renderFragment(
    <Icon name={name} class={className} />,
  );
  return container.querySelector("svg") as SVGSVGElement;
}

describe("Icon", () => {
  it("is decorative: hidden from assistive technology, not focusable, with no name of its own", async () => {
    const svg = await draw("check");
    expect(svg.getAttribute("aria-hidden")).toBe("true");
    expect(svg.getAttribute("focusable")).toBe("false");
    expect(svg.querySelector("title")).toBeNull();
    expect(svg.hasAttribute("aria-label")).toBe(false);
  });

  it("is drawn at the system size, in the colour of the text around it", async () => {
    const svg = await draw("check");
    expect(svg.getAttribute("width")).toBe("1em");
    expect(svg.getAttribute("height")).toBe("1em");
    expect(svg.getAttribute("fill")).toBe("currentColor");
    expect(svg.getAttribute("viewBox")).toBe("0 0 256 256");
  });

  it("carries the host's icon class, then the caller's", async () => {
    expect((await draw("check")).getAttribute("class")).toBe(icon);
    expect((await draw("check", "extra")).getAttribute("class")).toBe(
      `${icon} extra`,
    );
  });

  it("draws a different outline for each name", async () => {
    const outlines = await Promise.all(
      NAMES.map(async (name) =>
        (await draw(name)).querySelector("path")?.getAttribute("d"),
      ),
    );
    expect(outlines.every((outline) => (outline ?? "").length > 20)).toBe(true);
    expect(new Set(outlines).size).toBe(NAMES.length);
  });
});
