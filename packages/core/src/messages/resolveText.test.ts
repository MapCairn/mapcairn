// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { describe, expect, it, vi } from "vitest";
import { FakeMessageCatalog } from "../fakes/FakeMessageCatalog";
import { isMessageKey, resolveText, textOrMessage } from "./resolveText";

describe("resolveText", () => {
  it("looks a known key up in the active catalog", () => {
    const catalog = new FakeMessageCatalog({
      overrides: { "app.sheetTitle.settings": "Instellings" },
    });
    expect(resolveText(catalog, "app.sheetTitle.settings")).toBe("Instellings");
    expect(catalog.calls).toEqual([
      { key: "app.sheetTitle.settings", params: {} },
    ]);
  });

  it("returns a plain string unchanged without asking the catalog", () => {
    const catalog = new FakeMessageCatalog();
    expect(resolveText(catalog, "Earthquakes")).toBe("Earthquakes");
    expect(catalog.calls).toEqual([]);
  });

  it("passes an unknown dotted string through", () => {
    const catalog = new FakeMessageCatalog();
    expect(resolveText(catalog, "layer.nothing.name")).toBe(
      "layer.nothing.name",
    );
    expect(resolveText(catalog, "constructor")).toBe("constructor");
    expect(resolveText(catalog, "toString")).toBe("toString");
    expect(catalog.calls).toEqual([]);
  });

  it("tells a key from a string", () => {
    expect(isMessageKey("app.sheetTitle.settings")).toBe(true);
    expect(isMessageKey("Settings")).toBe(false);
    expect(isMessageKey("__proto__")).toBe(false);
  });
});

describe("resolveText with a host key", () => {
  const source = { key: "host.layer.name", text: "Rivers" };

  it("uses the catalog's translation of a host key", () => {
    const catalog = new FakeMessageCatalog({
      definitionTexts: { "host.layer.name": "Riviere" },
    });
    expect(resolveText(catalog, source)).toBe("Riviere");
  });

  it("falls back to the source text when the host key has no translation", () => {
    expect(resolveText(new FakeMessageCatalog(), source)).toBe("Rivers");
    const other = new FakeMessageCatalog({
      definitionTexts: { "host.other": "Ander" },
    });
    expect(resolveText(other, source)).toBe("Rivers");
  });

  it("does not read an inherited property as a translation, and says nothing", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const catalog = new FakeMessageCatalog({ definitionTexts: {} });
    expect(resolveText(catalog, { key: "toString", text: "Source" })).toBe(
      "Source",
    );
    expect(warn).not.toHaveBeenCalled();
    warn.mockRestore();
  });

  it("returns something that is not a text untouched", () => {
    const catalog = new FakeMessageCatalog();
    expect(resolveText(catalog, null as never)).toBeNull();
    const half = { key: "host.layer.name" };
    expect(resolveText(catalog, half as never)).toBe(half);
  });

  it("warns once for each blank key, and once for each catalog", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const blank = { "host.a": "", "host.b": " " };
    const first = new FakeMessageCatalog({ definitionTexts: blank });
    const second = new FakeMessageCatalog({ definitionTexts: blank });
    for (const catalog of [first, second]) {
      for (let pass = 0; pass < 2; pass += 1) {
        resolveText(catalog, { key: "host.a", text: "A" });
        resolveText(catalog, { key: "host.b", text: "B" });
      }
    }
    expect(warn).toHaveBeenCalledTimes(4);
    warn.mockRestore();
  });

  it("falls back and warns once when a supplied translation is blank", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const catalog = new FakeMessageCatalog({
      definitionTexts: { "host.layer.name": "  " },
    });
    expect(resolveText(catalog, source)).toBe("Rivers");
    expect(resolveText(catalog, source)).toBe("Rivers");
    expect(warn).toHaveBeenCalledTimes(1);
    warn.mockRestore();
  });

  it("keeps a shipped key and a plain string working beside host keys", () => {
    const catalog = new FakeMessageCatalog({
      definitionTexts: { "app.sheetTitle.settings": "Not used" },
      overrides: { "app.sheetTitle.settings": "Instellings" },
    });
    expect(resolveText(catalog, "app.sheetTitle.settings")).toBe("Instellings");
    expect(resolveText(catalog, "host.layer.name")).toBe("host.layer.name");
  });

  it("does not look a host key up through the typed catalog", () => {
    const catalog = new FakeMessageCatalog({
      definitionTexts: { "host.layer.name": "Riviere" },
    });
    resolveText(catalog, source);
    expect(catalog.calls).toEqual([]);
  });
});

describe("textOrMessage", () => {
  it("turns a key into a message with no parameters, and leaves a plain string alone", () => {
    expect(textOrMessage("app.sheetTitle.settings")).toEqual({
      key: "app.sheetTitle.settings",
      params: {},
    });
    expect(textOrMessage("Earthquakes")).toBe("Earthquakes");
  });

  it("passes a host-keyed text through for the one place that speaks it", () => {
    const hostText = { key: "host.layer.name", text: "Rivers" };
    expect(textOrMessage(hostText)).toBe(hostText);
  });
});
