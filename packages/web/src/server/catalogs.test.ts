// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { afterEach, describe, expect, it, vi } from "vitest";

afterEach(() => {
  vi.resetModules();
  vi.doUnmock("../i18n/hostLanguages");
});

describe("offeredCatalogs", () => {
  it("gives English as the main language and no other", async () => {
    const { offeredCatalogs } = await import("./catalogs");
    const { main, alternatives } = await offeredCatalogs();
    expect(main.language).toBe("en-US");
    expect(alternatives).toEqual([]);
    expect(main.t("settings.privacy.link", {})).toBe("Privacy policy");
  });

  it("loads once and shares the result between requests", async () => {
    const { offeredCatalogs } = await import("./catalogs");
    expect(offeredCatalogs()).toBe(offeredCatalogs());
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
    const { offeredCatalogs } = await import("./catalogs");
    await expect(offeredCatalogs()).rejects.toThrow("offline");
    await expect(offeredCatalogs()).resolves.toMatchObject({
      main: { language: "en-US" },
    });
  });

  it("fails when the default language is not among those loaded", async () => {
    vi.doMock("../i18n/hostLanguages", async (importOriginal) => {
      const original =
        await importOriginal<typeof import("../i18n/hostLanguages")>();
      return {
        ...original,
        OFFERED_LANGUAGE_TAGS: [],
      };
    });
    const { offeredCatalogs } = await import("./catalogs");
    await expect(offeredCatalogs()).rejects.toThrow(/no messages for "en-US"/);
  });
});
