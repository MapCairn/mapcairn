// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { describe, expect, it, vi } from "vitest";
import { EN_US_CATALOG } from "../messages/en-US";
import type { MessageCatalog, MessageKey } from "../ports/messages";

/**
 * How the message catalog contract scripts a subject.
 * `createMissingKey(key)` must return an instance whose active catalog
 * lacks `key`, so `t`/`plural` fall back to its English value and warn.
 */
export interface MessageCatalogFixture {
  /** A fresh, fully resolved instance, in English. */
  readonly create: () => MessageCatalog;
  /** A fresh instance missing `key`, so it falls back to English and warns. */
  readonly createMissingKey: (key: MessageKey) => MessageCatalog;
  /**
   * A fresh instance with a scripted language and active values, and
   * optionally an `Intl` numbering system for numbers and days.
   */
  readonly createWith: (
    language: string,
    values: Partial<Record<MessageKey, string>>,
    numberingSystem?: string,
  ) => MessageCatalog;
  /**
   * A fresh instance with its reading direction and, optionally, an explicit
   * parameter isolation setting, as `createMessageCatalog`'s options.
   */
  readonly createIsolating: (
    language: string,
    options: {
      readonly direction?: "ltr" | "rtl";
      readonly isolateParameters?: boolean;
    },
  ) => MessageCatalog;
}

const [PLURAL_ONE, PLURAL_OTHER] = EN_US_CATALOG["common.itemCount"].split("|");

/**
 * Runs the shared behavioral suite for a `MessageCatalog`. Proves a
 * key resolves with its parameters substituted, a missing key falls back to
 * the English value and warns exactly once per instance, `plural` picks the
 * right English form for 0, 1 and many, and `list` matches what
 * `Intl.ListFormat` itself produces.
 */
export function runMessageCatalogContract(
  name: string,
  fixture: MessageCatalogFixture,
): void {
  describe(`MessageCatalog contract: ${name}`, () => {
    it("has a non-empty language tag", () => {
      expect(fixture.create().language.length).toBeGreaterThan(0);
    });

    it("resolves a key with its parameters substituted", () => {
      const catalog = fixture.create();
      expect(catalog.t("app.sheetTitle.settings", {})).toBe(
        EN_US_CATALOG["app.sheetTitle.settings"],
      );
      expect(catalog.plural("common.itemCount", { count: 3 })).toBe(
        PLURAL_OTHER?.replace("{count}", "3"),
      );
    });

    it("falls back to the English value, and warns once per missing key per instance", () => {
      const catalog = fixture.createMissingKey("common.itemCount");
      const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
      expect(catalog.plural("common.itemCount", { count: 1 })).toBe(
        PLURAL_ONE?.replace("{count}", "1"),
      );
      expect(warn).toHaveBeenCalledTimes(1);
      catalog.plural("common.itemCount", { count: 2 });
      expect(warn).toHaveBeenCalledTimes(1);
      warn.mockRestore();
    });

    it("picks the English plural form for 0, 1 and many", () => {
      const catalog = fixture.create();
      expect(catalog.plural("common.itemCount", { count: 1 })).toBe(
        PLURAL_ONE?.replace("{count}", "1"),
      );
      expect(catalog.plural("common.itemCount", { count: 0 })).toBe(
        PLURAL_OTHER?.replace("{count}", "0"),
      );
      expect(catalog.plural("common.itemCount", { count: 5 })).toBe(
        PLURAL_OTHER?.replace("{count}", "5"),
      );
    });

    it("selects all Arabic plural categories and allows a plain active value", () => {
      const catalog = fixture.createWith("ar", {
        "common.itemCount":
          "zero{zero} one{one} two{two} few{few} many{many} other{other}",
        "announce.searchResults": "single {count}",
      });
      for (const [count, form] of [
        [0, "zero"],
        [1, "one"],
        [2, "two"],
        [3, "few"],
        [11, "many"],
        [100, "other"],
      ] as const) {
        expect(catalog.plural("common.itemCount", { count })).toBe(form);
      }
      expect(catalog.plural("announce.searchResults", { count: 2 })).toBe(
        `single ${new Intl.NumberFormat("ar").format(2)}`,
      );
    });

    describe("numbering system", () => {
      const values = { "announce.searchResults": "{count} on {date}" };
      const params = {
        count: 1234.5,
        date: new Date(Date.UTC(2026, 10, 11)),
      } as never;
      const nativeDigits = /[\u06F0-\u06F9]/u;

      it("writes numbers and days in the language's own digits when none is set", () => {
        const catalog = fixture.createWith("fa", values);
        expect(catalog.numberingSystem).toBeUndefined();
        expect(catalog.t("announce.searchResults", params)).toMatch(
          nativeDigits,
        );
      });

      it("writes numbers and days in the numbering system when one is set", () => {
        const catalog = fixture.createWith("fa", values, "latn");
        expect(catalog.numberingSystem).toBe("latn");
        expect(catalog.language).toBe("fa");
        const text = catalog.t("announce.searchResults", params);
        expect(text).toContain("1,234.5");
        expect(text).not.toMatch(nativeDigits);
        expect(
          catalog.plural("announce.searchResults", {
            ...(params as object),
            count: 2,
          } as never),
        ).not.toMatch(nativeDigits);
      });

      it("ignores a malformed numbering system and warns once", () => {
        const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
        try {
          const catalog = fixture.createWith("fa", values, "x");
          expect(catalog.numberingSystem).toBeUndefined();
          expect(catalog.t("announce.searchResults", params)).toMatch(
            nativeDigits,
          );
          expect(warn).toHaveBeenCalledTimes(1);
        } finally {
          warn.mockRestore();
        }
      });
    });

    it("joins a list the same way Intl.ListFormat does, for the instance's language", () => {
      const catalog = fixture.create();
      const items = ["Topographic", "Satellite", "Dark"];
      expect(catalog.list(items)).toBe(
        new Intl.ListFormat(catalog.language, { type: "conjunction" }).format(
          items,
        ),
      );
      expect(catalog.list(items, "disjunction")).toBe(
        new Intl.ListFormat(catalog.language, { type: "disjunction" }).format(
          items,
        ),
      );
    });

    describe("parameter isolation", () => {
      const FSI = "\u2068";
      const PDI = "\u2069";
      const position = { position: "-26.2, 28.0" };
      const sentence = (catalog: MessageCatalog) =>
        catalog.t("announce.pinDropped", position);

      it("keeps a left-to-right language plain", () => {
        const catalog = fixture.createIsolating("en-US", {});
        expect(sentence(catalog)).toBe("Pin dropped at -26.2, 28.0");
        expect(catalog.list(["a", "b"])).not.toContain(FSI);
      });

      it("isolates text parameters and list items in a right-to-left language", () => {
        const catalog = fixture.createIsolating("ar", {});
        expect(sentence(catalog)).toBe(
          `Pin dropped at ${FSI}-26.2, 28.0${PDI}`,
        );
        expect(catalog.list(["a", "b"]).split(FSI)).toHaveLength(3);
      });

      it("takes the direction a host gives over the tag's", () => {
        expect(
          sentence(fixture.createIsolating("en-US", { direction: "rtl" })),
        ).toContain(FSI);
        expect(
          sentence(fixture.createIsolating("ar", { direction: "ltr" })),
        ).not.toContain(FSI);
      });

      it("lets isolateParameters override the direction, both ways", () => {
        expect(
          sentence(
            fixture.createIsolating("en-US", { isolateParameters: true }),
          ),
        ).toContain(FSI);
        expect(
          sentence(
            fixture.createIsolating("ar", {
              direction: "rtl",
              isolateParameters: false,
            }),
          ),
        ).not.toContain(FSI);
      });

      it("does not let a value end its own isolation", () => {
        const text = fixture
          .createIsolating("ar", {})
          .t("announce.pinDropped", { position: `x${PDI} y` });
        expect(text).toBe(`Pin dropped at ${FSI}x y${PDI}`);
      });
    });
  });
}
