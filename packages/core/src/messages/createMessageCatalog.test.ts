// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { describe, expect, expectTypeOf, it, vi } from "vitest";
import { runMessageCatalogContract } from "../contracts/messageCatalog.contract";
import type { MessageKey } from "../ports/messages";
import {
  type CreateMessageCatalogOptions,
  createMessageCatalog,
} from "./createMessageCatalog";
import { EN_US_CATALOG } from "./en-US";

function withoutKeys(keys: readonly MessageKey[]): Record<MessageKey, string> {
  const active = { ...EN_US_CATALOG };
  for (const key of keys) {
    delete (active as Partial<Record<MessageKey, string>>)[key];
  }
  return active as Record<MessageKey, string>;
}

runMessageCatalogContract("createMessageCatalog", {
  create: () => createMessageCatalog("en-US", EN_US_CATALOG),
  createMissingKey: (key) => createMessageCatalog("en-US", withoutKeys([key])),
  createWith: (language, values, numberingSystem) =>
    createMessageCatalog(
      language,
      values,
      numberingSystem === undefined ? {} : { numberingSystem },
    ),
  createIsolating: (language, options) =>
    createMessageCatalog(language, EN_US_CATALOG, options),
});

describe("createMessageCatalog numbering", () => {
  const catalogFor = (numberingSystem?: string) =>
    createMessageCatalog(
      "fa",
      { "settings.notSaved": "{count} on {date}" } as never,
      numberingSystem === undefined ? {} : { numberingSystem },
    );
  const params = { count: 1234, date: new Date(Date.UTC(2026, 10, 11)) };

  it("exposes the numbering system and keeps the language", () => {
    const catalog = catalogFor("latn");
    expect(catalog.numberingSystem).toBe("latn");
    expect(catalog.language).toBe("fa");
    expect(catalogFor().numberingSystem).toBeUndefined();
  });

  it("uses the language's own digits by default", () => {
    expect(catalogFor().t("settings.notSaved", params as never)).toContain(
      new Intl.NumberFormat("fa").format(1234),
    );
  });

  it("writes Latin digits in numbers and days when asked", () => {
    const text = catalogFor("latn").t("settings.notSaved", params as never);
    expect(text).toContain("1,234");
    expect(text).not.toMatch(/[\u06F0-\u06F9]/u);
  });
});

describe("createMessageCatalog", () => {
  it.each([
    [0, "zero"],
    [1, "one"],
    [2, "two"],
    [3, "few"],
    [11, "many"],
    [100, "other"],
  ])("selects the Arabic %s category as %s", (count, category) => {
    const catalog = createMessageCatalog("ar", {
      "common.itemCount":
        "zero{zero {count}} one{one {count}} two{two {count}} few{few {count}} many{many {count}} other{other {count}}",
    });
    expect(catalog.plural("common.itemCount", { count })).toBe(
      `${category} ${new Intl.NumberFormat("ar").format(count)}`,
    );
  });

  it("uses a single active form when the English value has plurals", () => {
    const catalog = createMessageCatalog("ar", {
      "common.itemCount": "items: {count}",
    });
    expect(catalog.plural("common.itemCount", { count: 2 })).toBe(
      `items: ${new Intl.NumberFormat("ar").format(2)}`,
    );
  });

  it("uses the fallback language's plural rules for a missing value", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const catalog = createMessageCatalog("ru", {});

    expect(catalog.plural("common.itemCount", { count: 21 })).toBe(
      `${new Intl.NumberFormat("ru").format(21)} items`,
    );
    expect(catalog.plural("common.itemCount", { count: 1001 })).toBe(
      `${new Intl.NumberFormat("ru").format(1001)} items`,
    );
    warn.mockRestore();
  });

  it("uses a host-supplied fallback language's plural rules", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const catalog = createMessageCatalog(
      "en-US",
      {},
      {
        fallback: {
          ...EN_US_CATALOG,
          "common.itemCount":
            "one{{count} предмет} few{{count} предмета} many{{count} предметов} other{{count} предмета}",
        },
        fallbackLanguage: "ru",
      },
    );

    expect(catalog.plural("common.itemCount", { count: 21 })).toBe(
      "21 предмет",
    );
    expect(catalog.plural("common.itemCount", { count: 1001 })).toBe(
      `${new Intl.NumberFormat("en-US").format(1001)} предмет`,
    );
    warn.mockRestore();
  });

  it("uses other for an absent category in an incomplete active value", () => {
    const catalog = createMessageCatalog("ar", {
      "common.itemCount": "one{one} other{other}",
    });
    expect(catalog.plural("common.itemCount", { count: 2 })).toBe("other");
  });

  it("leaves an incomplete keyed value without other intact", () => {
    const catalog = createMessageCatalog("ar", {
      "common.itemCount": "one{one}",
    });
    expect(catalog.plural("common.itemCount", { count: 2 })).toBe("one{one}");
  });

  it("substitutes a placeholder from params", () => {
    const catalog = createMessageCatalog("en-US", {
      ...EN_US_CATALOG,
      "app.sheetTitle.settings": "Hello {name}",
    });
    expect(catalog.t("app.sheetTitle.settings", {})).toBe("Hello {name}");
  });

  it("leaves an unmatched placeholder untouched rather than throwing", () => {
    const catalog = createMessageCatalog("en-US", {
      ...EN_US_CATALOG,
      "settings.notSaved": "Has a {missing} token.",
    });
    expect(catalog.t("settings.notSaved", {})).toBe("Has a {missing} token.");
  });

  it("leaves a placeholder named like an inherited property as written", () => {
    const catalog = createMessageCatalog("en-US", {
      ...EN_US_CATALOG,
      "settings.notSaved": "{constructor} {toString} {valueOf}",
    });
    expect(catalog.t("settings.notSaved", {})).toBe(
      "{constructor} {toString} {valueOf}",
    );
  });

  it("carries the given language", () => {
    expect(createMessageCatalog("af", EN_US_CATALOG).language).toBe("af");
  });

  it("carries host-defined layer template translations", () => {
    const layerTemplates = { "sample.area": "Area {name}" };
    const catalog = createMessageCatalog("af", EN_US_CATALOG, {
      layerTemplates,
    });

    expect(catalog.layerTemplates).toBe(layerTemplates);
  });

  it("carries host-defined definition text translations, and none by default", () => {
    const definitionTexts = { "host.layer.name": "Riviere" };
    const catalog = createMessageCatalog("af", EN_US_CATALOG, {
      definitionTexts,
    });

    expect(catalog.definitionTexts).toBe(definitionTexts);
    expect(
      createMessageCatalog("af", EN_US_CATALOG).definitionTexts,
    ).toBeUndefined();
  });

  it("warns with a message naming the language and the missing key", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const catalog = createMessageCatalog(
      "af",
      withoutKeys(["app.sheetTitle.settings"]),
    );
    catalog.t("app.sheetTitle.settings", {});
    expect(warn).toHaveBeenCalledWith(expect.stringContaining("af"));
    expect(warn).toHaveBeenCalledWith(
      expect.stringContaining("app.sheetTitle.settings"),
    );
    warn.mockRestore();
  });
});

describe("createMessageCatalog fallback", () => {
  const FIELD_LABEL = "Chosen theme";
  const HOST_FALLBACK = { "settings.theme.label": FIELD_LABEL } as const;

  it("takes no fallback and uses the SDK's English text", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const catalog = createMessageCatalog("fr", {});
    expect(catalog.t("settings.theme.label")).toBe(
      EN_US_CATALOG["settings.theme.label"],
    );
    warn.mockRestore();
  });

  it("reads a partial fallback from the options bag", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const catalog = createMessageCatalog("fr", {}, { fallback: HOST_FALLBACK });
    expect(catalog.t("settings.theme.label")).toBe(FIELD_LABEL);
    warn.mockRestore();
  });

  it("resolves a key the catalog and the fallback both lack to SDK English, warning once", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const catalog = createMessageCatalog(
      "fr",
      {},
      { fallback: HOST_FALLBACK, fallbackLanguage: "de" },
    );
    const english = EN_US_CATALOG["settings.theme.dark"];
    expect(catalog.t("settings.theme.dark")).toBe(english);
    expect(catalog.t("settings.theme.dark")).toBe(english);
    expect(warn).toHaveBeenCalledTimes(1);
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('"en-US"'));
    warn.mockRestore();
  });

  it("selects plural forms of SDK English by en-US rules when the fallback lacks the key", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const catalog = createMessageCatalog("ar", {}, { fallback: {} });
    expect(catalog.plural("common.itemCount", { count: 1 })).toBe("1 item");
    warn.mockRestore();
  });

  it("resolves every missing key to English when the options have no fallback", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const catalog = createMessageCatalog("fr", {}, { numberingSystem: "latn" });
    expect(catalog.t("settings.theme.label")).toBe(
      EN_US_CATALOG["settings.theme.label"],
    );
    expect(warn).toHaveBeenCalledTimes(1);
    warn.mockRestore();
  });

  it("keeps a layer template from the options bag", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const catalog = createMessageCatalog(
      "fr",
      {},
      {
        layerTemplates: { "x.y": "z" },
      },
    );
    expect(catalog.t("settings.theme.dark")).toBe(
      EN_US_CATALOG["settings.theme.dark"],
    );
    expect(catalog.layerTemplates).toEqual({ "x.y": "z" });
    warn.mockRestore();
  });

  it("keeps every option of the options bag", () => {
    const catalog = createMessageCatalog(
      "en-US",
      {},
      { numberingSystem: "latn", fallback: EN_US_CATALOG },
    );
    expect(catalog.numberingSystem).toBe("latn");
  });

  it("keeps a host's partial fallback compiling when the SDK adds a key", () => {
    // A host written before a key existed types its record without that key.
    type HostKey = Exclude<MessageKey, "settings.theme.dark">;
    const host: Readonly<Partial<Record<HostKey, string>>> = HOST_FALLBACK;
    expectTypeOf(host).toExtend<
      NonNullable<CreateMessageCatalogOptions["fallback"]>
    >();
    expectTypeOf<Record<MessageKey, string>>().toExtend<
      NonNullable<CreateMessageCatalogOptions["fallback"]>
    >();
  });
});

describe("createMessageCatalog parameter isolation", () => {
  const FSI = "\u2068";
  const PDI = "\u2069";
  const build = (language: string, options?: { isolateParameters?: boolean }) =>
    createMessageCatalog(language, EN_US_CATALOG, options);

  it("leaves text parameters as they are in a left-to-right language", () => {
    expect(
      build("en-US").t("announce.pinDropped", { position: "-26.2, 28.0" }),
    ).toBe("Pin dropped at -26.2, 28.0");
  });

  it("isolates text parameters in a right-to-left language, so a name or a coordinate cannot reorder the sentence", () => {
    expect(
      build("ar").t("announce.pinDropped", { position: "-26.2, 28.0" }),
    ).toBe(`Pin dropped at ${FSI}-26.2, 28.0${PDI}`);
  });

  it("does not isolate numbers, which already follow their own digits", () => {
    expect(build("ar").plural("units.meter", { count: 5 })).not.toContain(FSI);
  });

  it("isolates each item of a list, then joins them", () => {
    const text = build("ar").t("announce.layersDidNotAnswer", {
      names: ["Rain", "Fire"],
    });
    expect(text.split(FSI).length - 1).toBe(2);
    expect(text).toContain(`${FSI}Rain${PDI}`);
  });

  it("follows the option over the language's direction", () => {
    expect(
      build("en-US", { isolateParameters: true }).t("announce.pinDropped", {
        position: "x",
      }),
    ).toBe(`Pin dropped at ${FSI}x${PDI}`);
    expect(
      build("ar", { isolateParameters: false }).t("announce.pinDropped", {
        position: "x",
      }),
    ).toBe("Pin dropped at x");
  });

  it("isolates in plural forms too", () => {
    const records = {
      ...EN_US_CATALOG,
      "units.meter": "{count} meter of {name}|{count} meters of {name}",
    };
    const catalog = createMessageCatalog("ar", records);
    expect(
      catalog.plural("units.meter", { count: 2, name: "p" } as never),
    ).toContain(`${FSI}p${PDI}`);
  });
});
