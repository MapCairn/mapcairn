/** @jsxImportSource hono/jsx */
// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { describe, expect, it } from "vitest";
import { MARK_VIEW_BOX } from "../app/cairnStones";
import { Brand } from "./Brand";
import { renderFragment } from "./render";

/** The lockup as the server writes it, parsed into a detached element. */
async function brand(): Promise<HTMLElement> {
  const container = document.createElement("div");
  container.innerHTML = await renderFragment(<Brand />);
  return container;
}

describe("Brand mark", () => {
  it("is decorative: hidden from assistive technology and never focusable", async () => {
    const mark = (await brand()).querySelector('[data-testid="brand-mark"]');
    expect(mark).toHaveAttribute("aria-hidden", "true");
    expect(mark).toHaveAttribute("focusable", "false");
    expect(mark?.querySelector("title")).toBeNull();
  });

  it("stacks four stones, each drawn as a halo under its outline, with the SVG attributes spelt as SVG spells them", async () => {
    const polygons = (await brand()).querySelectorAll("polygon");
    expect(polygons).toHaveLength(8);
    for (let index = 0; index < polygons.length; index += 2) {
      const [halo, stone] = [polygons[index], polygons[index + 1]];
      expect(halo?.getAttribute("points")).toBe(stone?.getAttribute("points"));
      expect(Number(halo?.getAttribute("stroke-width"))).toBeGreaterThan(
        Number(stone?.getAttribute("stroke-width")),
      );
    }
    expect((await brand()).querySelector("g[stroke-linejoin]")).not.toBeNull();
    expect((await brand()).querySelector("svg")?.getAttribute("viewBox")).toBe(
      MARK_VIEW_BOX,
    );
  });

  it("takes its colours from the stylesheet: no colour or style attribute", async () => {
    const root = await brand();
    expect(root.querySelector("[style]")).toBeNull();
    for (const element of root.querySelectorAll("[fill], [stroke]")) {
      const colours = [
        element.getAttribute("fill"),
        element.getAttribute("stroke"),
      ];
      for (const colour of colours) {
        expect(colour ?? "").not.toMatch(/^(#|rgb|oklch)/);
      }
    }
  });
});

describe("Brand name", () => {
  it("spells the name of the project", async () => {
    expect(
      (await brand()).querySelector('[data-testid="brand-name"]'),
    ).toHaveTextContent("MapCairn");
  });
});
