// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { afterEach, describe, expect, it, vi } from "vitest";
import { createMessageCatalogue } from "../messages/createMessageCatalogue";
import { formatDay, formatNumber } from "./format";

afterEach(() => {
  vi.restoreAllMocks();
});

describe("formatters are built once for each locale and set of options", () => {
  it("reuses a number formatter and still formats by locale and options", () => {
    const build = vi.spyOn(Intl, "NumberFormat");
    expect(formatNumber(1234.5, "de-DE")).toBe("1.234,5");
    expect(formatNumber(9876.5, "de-DE")).toBe("9.876,5");
    expect(formatNumber(1234.5, "en-GB")).toBe("1,234.5");
    expect(formatNumber(1.26, "de-DE", { maximumFractionDigits: 1 })).toBe(
      "1,3",
    );
    expect(formatNumber(1.26, "de-DE", { maximumFractionDigits: 1 })).toBe(
      "1,3",
    );
    expect(build).toHaveBeenCalledTimes(3);
  });

  it("reuses a day formatter", () => {
    const build = vi.spyOn(Intl, "DateTimeFormat");
    const day = new Date(Date.UTC(2026, 10, 11));
    expect(formatDay(day, "fr-FR")).toBe("11 novembre 2026");
    expect(formatDay(day, "fr-FR")).toBe("11 novembre 2026");
    expect(build).toHaveBeenCalledTimes(1);
  });

  it("reuses plural rules and list formats across messages", () => {
    const plural = vi.spyOn(Intl, "PluralRules");
    const list = vi.spyOn(Intl, "ListFormat");
    const catalogue = createMessageCatalogue("ru", {
      "common.itemCount":
        "one{{count} предмет} few{{count} предмета} many{{count} предметов} other{{count} предмета}",
      "settings.notSaved": "Из {names}",
    } as never);
    for (let round = 0; round < 3; round += 1) {
      expect(catalogue.plural("common.itemCount", { count: 3 })).toBe(
        "3 предмета",
      );
      expect(
        catalogue.t("settings.notSaved", { names: ["а", "б"] } as never),
      ).toBe("Из а и б");
    }
    expect(plural).toHaveBeenCalledTimes(1);
    expect(list).toHaveBeenCalledTimes(1);
  });
});

describe("the cache stays small", () => {
  it("starts again once it holds more than a hundred formatters", () => {
    const build = vi.spyOn(Intl, "NumberFormat");
    for (let index = 0; index < 101; index += 1) {
      formatNumber(1, `en-x-n${index}`);
    }
    const before = build.mock.calls.length;
    formatNumber(1, "en-x-n0");
    expect(build.mock.calls.length).toBe(before + 1);
  });
});
