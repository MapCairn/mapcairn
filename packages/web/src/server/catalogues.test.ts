// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { afterEach, describe, expect, it, vi } from "vitest";

afterEach(() => {
  vi.resetModules();
  vi.doUnmock("../i18n/hostLanguages");
});

describe("offeredCatalogues", () => {
  it("gives English as the main language and Afrikaans beside it", async () => {
    const { offeredCatalogues } = await import("./catalogues");
    const { main, alternatives } = await offeredCatalogues();
    expect(main.language).toBe("en-GB");
    expect(alternatives.map(({ language }) => language)).toEqual(["af"]);
    expect(main.t("privacy.title", {})).toBe("Privacy policy");
    expect(alternatives[0]?.t("privacy.title", {})).toBe("Privaatheidsbeleid");
  });

  it("loads once and shares the result between requests", async () => {
    const { offeredCatalogues } = await import("./catalogues");
    expect(offeredCatalogues()).toBe(offeredCatalogues());
  });

  it("does not keep a failed load, so the next request tries again", async () => {
    vi.doMock("../i18n/hostLanguages", async (importOriginal) => {
      const original =
        await importOriginal<typeof import("../i18n/hostLanguages")>();
      let calls = 0;
      return {
        ...original,
        loadLanguage: (tag: string) => {
          calls += 1;
          if (calls === 1) {
            throw new Error("offline");
          }
          return original.loadLanguage(tag);
        },
      };
    });
    const { offeredCatalogues } = await import("./catalogues");
    await expect(offeredCatalogues()).rejects.toThrow("offline");
    await expect(offeredCatalogues()).resolves.toMatchObject({
      main: { language: "en-GB" },
    });
  });

  it("fails when the default language is not among those loaded", async () => {
    vi.doMock("../i18n/hostLanguages", async (importOriginal) => {
      const original =
        await importOriginal<typeof import("../i18n/hostLanguages")>();
      return {
        ...original,
        OFFERED_LANGUAGE_TAGS: ["af"],
      };
    });
    const { offeredCatalogues } = await import("./catalogues");
    await expect(offeredCatalogues()).rejects.toThrow(
      /no messages for "en-GB"/,
    );
  });
});
