// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { expect, test } from "./fixtures";
import { collapseCredits } from "./support/states";

/** The project's touch target size, in CSS pixels (`size.minTarget` at the default text size). */
const MIN_TARGET_PX = 44;

/** The screen inset every control rests at, in CSS pixels (`space.inset`). */
const INSET_PX = 12;

const DESKTOP = { width: 1440, height: 900 } as const;
const PHONE = { width: 390, height: 844 } as const;

test.use({ reducedMotion: "reduce", fastCredits: true });

test.describe("the credits button and links", () => {
  for (const [name, viewport] of Object.entries({
    desktop: DESKTOP,
    phone: PHONE,
  })) {
    test(`every credits link is at least 44px tall on ${name}`, async ({
      page,
      mapPage,
    }) => {
      await page.setViewportSize(viewport);
      await mapPage.goto();
      const links = mapPage.creditsRegion.getByRole("link");
      await expect(links.first()).toBeVisible();
      const count = await links.count();
      expect(count).toBeGreaterThan(0);
      for (let index = 0; index < count; index += 1) {
        const box = await links.nth(index).boundingBox();
        expect(box?.height ?? 0).toBeGreaterThanOrEqual(MIN_TARGET_PX);
      }
    });
  }

  test("the credits button rests one inset above the bottom edge on desktop", async ({
    page,
    mapPage,
  }) => {
    await page.setViewportSize(DESKTOP);
    await mapPage.goto();
    await collapseCredits(mapPage);
    const box = await mapPage.creditsButton.boundingBox();
    expect(box).not.toBeNull();
    const bottomGap = DESKTOP.height - ((box?.y ?? 0) + (box?.height ?? 0));
    expect(Math.abs(bottomGap - INSET_PX)).toBeLessThanOrEqual(1);
  });

  test("the credits button is a round 44px disc", async ({ mapPage }) => {
    await mapPage.goto();
    await collapseCredits(mapPage);
    const radius = await mapPage.creditsButton.evaluate(
      (element) => getComputedStyle(element).borderTopLeftRadius,
    );
    const box = await mapPage.creditsButton.boundingBox();
    expect(box?.width ?? 0).toBeGreaterThanOrEqual(MIN_TARGET_PX);
    expect(Number.parseFloat(radius)).toBeGreaterThanOrEqual(
      (box?.width ?? 0) / 2,
    );
  });
});
