// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { describe, expect, it } from "vitest";
import { runMessageCatalogContract } from "../contracts/messageCatalog.contract";
import { FakeMessageCatalog } from "./FakeMessageCatalog";

runMessageCatalogContract("FakeMessageCatalog", {
  create: () => new FakeMessageCatalog(),
  createMissingKey: (key) => new FakeMessageCatalog({ missingKeys: [key] }),
  createWith: (language, overrides, numberingSystem) =>
    new FakeMessageCatalog({ language, overrides, numberingSystem }),
  createIsolating: (language, options) =>
    new FakeMessageCatalog({ language, ...options }),
});

describe("FakeMessageCatalog", () => {
  it("defaults to en-US", () => {
    expect(new FakeMessageCatalog().language).toBe("en-US");
  });

  it("takes a different language", () => {
    expect(new FakeMessageCatalog({ language: "af" }).language).toBe("af");
  });

  it("records every t and plural call, in order, with its key and params", () => {
    const catalog = new FakeMessageCatalog();
    catalog.t("app.sheetTitle.settings", {});
    catalog.plural("common.itemCount", { count: 2 });
    expect(catalog.calls).toEqual([
      { key: "app.sheetTitle.settings", params: {} },
      { key: "common.itemCount", params: { count: 2 } },
    ]);
  });

  it("scripts a placeholder mismatch through an override", () => {
    const catalog = new FakeMessageCatalog({
      overrides: { "settings.notSaved": "Has a {missing} token." },
    });
    expect(catalog.t("settings.notSaved", {})).toBe("Has a {missing} token.");
  });

  it("list formats with Intl.ListFormat and needs no scripting", () => {
    const catalog = new FakeMessageCatalog({ language: "en-US" });
    expect(catalog.list(["A", "B"])).toBe(
      new Intl.ListFormat("en-US", { type: "conjunction" }).format(["A", "B"]),
    );
  });

  it("carries a numbering system and formats numbers with it", () => {
    const catalog = new FakeMessageCatalog({
      language: "fa",
      numberingSystem: "latn",
      overrides: { "common.itemCount": "{count}" },
    });
    expect(catalog.numberingSystem).toBe("latn");
    expect(catalog.t("common.itemCount", { count: 1234 })).toBe("1,234");
  });
});
