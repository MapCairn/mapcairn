// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import type { Locator } from "@playwright/test";
import { expect, test } from "./fixtures";
import type { MapPage } from "./pages/MapPage";
import { enterState } from "./support/states";

/*
 * Floating chrome keeps its edge over a dark map: in the dark theme each
 * surface carries a pale 1px ring (`chromeBorder`), and in the light theme the
 * border stays transparent because the shadow is the edge. DESIGN.md,
 * "Elevation". The 3:1 contrast of the ring is proved on the token values in
 * `packages/theme/src/contrast.test.ts`; this proves the ring reaches every
 * surface.
 */

test.use({ reducedMotion: "reduce", fastCredits: true });

const VIEWPORTS = [
  { name: "phone", width: 390, height: 844 },
  { name: "tablet", width: 820, height: 1180 },
  { name: "desktop", width: 1440, height: 900 },
] as const;

/** The lowest alpha that still reads as a ring over a dark map. */
const MIN_RING_ALPHA = 0.3;

interface Edge {
  readonly width: number;
  readonly alpha: number;
}

/**
 * Reads the border of the surface around an element: the element itself, or
 * the nearest ancestor that has one.
 */
async function edgeOf(surface: Locator): Promise<Edge> {
  return surface.evaluate((element) => {
    const canvas = document.createElement("canvas");
    canvas.width = 1;
    canvas.height = 1;
    const context = canvas.getContext("2d", { willReadFrequently: true });
    if (!context) {
      throw new Error("No 2d canvas context");
    }
    let node: Element | null = element;
    while (node) {
      const style = getComputedStyle(node);
      if (Number.parseFloat(style.borderTopWidth) > 0) {
        context.clearRect(0, 0, 1, 1);
        context.fillStyle = style.borderTopColor;
        context.fillRect(0, 0, 1, 1);
        return {
          width: Number.parseFloat(style.borderTopWidth),
          alpha: (context.getImageData(0, 0, 1, 1).data[3] ?? 0) / 255,
        };
      }
      node = node.parentElement;
    }
    return { width: 0, alpha: 0 };
  });
}

/** A control inside each floating surface that is on screen, by the surface's name. */
function surfaces(mapPage: MapPage): Record<string, Locator> {
  return {
    "the search pill": mapPage.searchInput,
    "the tool bar": mapPage.mapOptionsButton,
  };
}

/** Checks each named surface carries the edge the theme calls for. */
async function expectEdges(
  named: Record<string, Locator>,
  colorScheme: "light" | "dark",
): Promise<void> {
  for (const [name, surface] of Object.entries(named)) {
    const edge = await edgeOf(surface);
    expect(edge.width, `${name} border width`).toBeGreaterThan(0);
    if (colorScheme === "dark") {
      expect(edge.alpha, `${name} ring`).toBeGreaterThanOrEqual(MIN_RING_ALPHA);
    } else {
      expect(edge.alpha, `${name} border`).toBe(0);
    }
  }
}

test.describe("floating chrome edge", () => {
  for (const viewport of VIEWPORTS) {
    for (const colorScheme of ["light", "dark"] as const) {
      test(`${colorScheme} theme at ${viewport.name}: the surfaces carry the theme's edge`, async ({
        page,
        mapPage,
      }) => {
        await page.setViewportSize(viewport);
        await page.emulateMedia({ colorScheme });
        await mapPage.goto();
        await enterState(mapPage, "rest");
        await expectEdges(surfaces(mapPage), colorScheme);
        await enterState(mapPage, "sheet open");
        await expectEdges({ "the sheet": mapPage.sheet }, colorScheme);
      });

      test(`${colorScheme} theme at ${viewport.name}: the Draw toolbar carries the theme's edge`, async ({
        page,
        mapPage,
      }) => {
        await page.setViewportSize(viewport);
        await page.emulateMedia({ colorScheme });
        await mapPage.goto();
        await enterState(mapPage, "draw active");
        await expectEdges(
          { "the Draw toolbar": mapPage.drawToolbar },
          colorScheme,
        );
      });
    }
  }
});
