// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { createHash } from "node:crypto";
import {
  buildThemeBootstrapScript,
  createLanguageCatalogue,
  createMessageCatalogue,
  EN_GB_CATALOGUE,
} from "@mapcairn/core";
import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures";
import { MapPage } from "./pages/MapPage";
import { axeViolations } from "./support/a11y";
import {
  catalogueText,
  offerSampleLanguages,
  SAMPLE_LANGUAGES,
  type SampleLanguage,
  storedLanguage,
  storeLanguageBeforeLoad,
} from "./support/language";

/*
 * The reference site offers English only. This spec proves the mechanism with
 * a sample language the test seam offers (`en-XA`, accented and expanded
 * English): the page says which language it is in, the chrome speaks it, and
 * the choice in Settings sticks. It also proves that a language the site no
 * longer offers, such as one stored by an earlier visit, leaves the page in
 * English.
 */
test.use({ reducedMotion: "reduce" });

test("the English product page stays English before app scripts run, whatever language an earlier visit stored", async ({
  page,
}) => {
  await page.addInitScript(storeLanguageBeforeLoad, storedLanguage("af"));
  await page.route("**/*", (route) =>
    route.request().resourceType() === "script"
      ? route.abort()
      : route.fallback(),
  );
  await page.goto("/");
  await expect(page.locator("html")).toHaveAttribute("lang", "en-GB");
  await expect(page.locator("html")).toHaveAttribute("dir", "ltr");
});

test("a stored sample right-to-left language is marked before app scripts run", async ({
  page,
}) => {
  // 1. Offer a sample catalogue and store its tag before loading the map.
  const sample = createLanguageCatalogue(
    [
      { tag: "en-GB", label: "English" },
      { tag: "ar", label: "Arabic" },
    ],
    "en-GB",
    (tag) => createMessageCatalogue(tag, EN_GB_CATALOGUE, EN_GB_CATALOGUE),
  );
  expect((await sample.load("ar")).language).toBe("ar");
  const bootstrap = buildThemeBootstrapScript(sample.languages);
  const hash = createHash("sha256").update(bootstrap).digest("base64");
  await page.addInitScript(storeLanguageBeforeLoad, storedLanguage("ar"));
  await page.addInitScript(() => {
    Object.defineProperty(Intl, "Locale", { value: undefined });
  });
  await page.addInitScript(() => {
    const observer = new MutationObserver(() => {
      if (document.body) {
        Object.assign(window, {
          __firstLanguage: document.documentElement.lang,
          __firstDirection: document.documentElement.dir,
        });
        observer.disconnect();
      }
    });
    observer.observe(document, { childList: true, subtree: true });
  });
  await page.route("**/*", (route) =>
    route.request().resourceType() === "script"
      ? route.abort()
      : route.fallback(),
  );
  await page.route("**/map", async (route) => {
    const response = await route.fetch();
    const html = await response.text();
    expect(html).toMatch(/<script>\(function\(\)/);
    const body = html.replace(
      /<script>\(function\(\)[\s\S]*?<\/script>/,
      `<script>${bootstrap}</script>`,
    );
    const headers = response.headers();
    const policy = headers["content-security-policy"] ?? "";
    expect(policy).toContain("script-src");
    headers["content-security-policy"] = policy.replace(
      "script-src ",
      `script-src 'sha256-${hash}' `,
    );
    await route.fulfill({ response, headers, body });
  });
  await page.goto("/map");
  expect(
    await page.evaluate(() => {
      const observed = window as Window & {
        __firstLanguage?: string;
        __firstDirection?: string;
      };
      return [observed.__firstLanguage, observed.__firstDirection];
    }),
  ).toEqual(["ar", "rtl"]);
  await expect(page.locator("html")).toHaveAttribute("lang", "ar");
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
});

test.describe("with the sample language chosen", () => {
  test.use({ language: "en-XA" });

  test("the chrome speaks it", async ({ page, mapPage, messages }) => {
    await mapPage.goto();
    await expect(page.locator("html")).toHaveAttribute("lang", "en-XA");
    await expect(mapPage.searchInput).toBeVisible();
    await mapPage.openSettings();
    await expect(mapPage.settingsHeading).toBeVisible();
    await expect(page.getByTestId("settings-privacy-note")).toContainText(
      messages["host.notes.privacy"].slice(0, 12),
    );
  });
});

test.describe("a language the site no longer offers", () => {
  test("stored by an earlier visit, leaves the map in English", async ({
    page,
    mapPage,
  }) => {
    await page.addInitScript(storeLanguageBeforeLoad, storedLanguage("af"));
    await mapPage.goto();
    await expect(page.locator("html")).toHaveAttribute("lang", "en-GB");
    await expect(mapPage.searchInput).toBeVisible();
  });

  test("named by the browser alone, leaves the map in English", async ({
    page,
    mapPage,
  }) => {
    await page.addInitScript(() => {
      Object.defineProperty(navigator, "languages", { value: ["af-ZA"] });
    });
    await mapPage.goto();
    await expect(page.locator("html")).toHaveAttribute("lang", "en-GB");
  });
});

test("the Language setting appears when a language is offered, switches to it and back, and is remembered", async ({
  page,
}) => {
  await page.addInitScript(offerSampleLanguages, [
    SAMPLE_LANGUAGES["en-XA"] as SampleLanguage,
  ]);
  const english = new MapPage(page, EN_GB_CATALOGUE);
  await english.goto();
  await expect(page.locator("html")).toHaveAttribute("lang", "en-GB");
  await english.openSettings();
  const languages = page.getByRole("combobox", { name: "Language" });
  await expect(languages.getByRole("option")).toHaveText([
    "English (auto)",
    "English",
    "English (expanded)",
  ]);

  await languages.selectOption("en-XA");
  const sample = new MapPage(page, catalogueText("en-XA"));
  await expect(page.locator("html")).toHaveAttribute("lang", "en-XA");
  await expect(sample.settingsHeading).toBeVisible();

  await page.reload();
  await sample.waitForMap();
  await expect(page.locator("html")).toHaveAttribute("lang", "en-XA");
  await expect(sample.searchInput).toBeVisible();

  await sample.openSettings();
  await page.getByTestId("language-select").selectOption("en-GB");
  await expect(page.locator("html")).toHaveAttribute("lang", "en-GB");
  await expect(english.settingsHeading).toBeVisible();
});

test.describe("the error page", () => {
  const MISSING_PAGE = "/this-route-does-not-exist";

  /** The page's heading, in the language of `text`. */
  function notFoundHeading(page: Page, text: typeof EN_GB_CATALOGUE) {
    return page.getByRole("heading", {
      level: 1,
      name: text["app.error.notFound.title"],
    });
  }

  test.describe("with English chosen", () => {
    test.use({ language: "en-GB" });

    for (const colorScheme of ["light", "dark"] as const) {
      test(`passes axe in English in ${colorScheme} @a11y`, async ({
        page,
      }) => {
        await page.emulateMedia({ colorScheme });
        await page.goto(MISSING_PAGE);
        await expect(notFoundHeading(page, EN_GB_CATALOGUE)).toBeVisible();
        expect(await axeViolations(page)).toEqual([]);
      });
    }
  });

  test.describe("with a browser that asks for a language the site does not offer", () => {
    test.use({ locale: "af-ZA" });

    test("stays in English", async ({ page }) => {
      await page.goto(MISSING_PAGE);
      await expect(notFoundHeading(page, EN_GB_CATALOGUE)).toBeVisible();
      await expect(page.locator("html")).toHaveAttribute("lang", "en-GB");
    });
  });

  test.describe("with a stored language the site does not offer", () => {
    test("stays in English", async ({ page }) => {
      await page.addInitScript(() => {
        localStorage.setItem("mapcairn:language", JSON.stringify("fr"));
      });
      await page.goto(MISSING_PAGE);
      await expect(notFoundHeading(page, EN_GB_CATALOGUE)).toBeVisible();
      await expect(page.locator("html")).toHaveAttribute("lang", "en-GB");
    });
  });
});
