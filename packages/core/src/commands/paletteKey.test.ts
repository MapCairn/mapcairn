// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { describe, expect, it } from "vitest";
import { mapKeyAction } from "../keyboard";
import { isPaletteKey, type PaletteKeyEvent } from "./paletteKey";

function press(overrides: Partial<PaletteKeyEvent> = {}): PaletteKeyEvent {
  return {
    key: "k",
    shiftKey: false,
    ctrlKey: false,
    metaKey: false,
    altKey: false,
    ...overrides,
  };
}

describe("isPaletteKey", () => {
  it("accepts Command+K on an Apple platform and not Ctrl+K", () => {
    expect(isPaletteKey(press({ metaKey: true }), "apple")).toBe(true);
    expect(isPaletteKey(press({ ctrlKey: true }), "apple")).toBe(false);
  });

  it("accepts Ctrl+K elsewhere and not Meta+K", () => {
    expect(isPaletteKey(press({ ctrlKey: true }), "other")).toBe(true);
    expect(isPaletteKey(press({ metaKey: true }), "other")).toBe(false);
  });

  it("accepts the capital letter, which Caps Lock gives", () => {
    expect(isPaletteKey(press({ key: "K", ctrlKey: true }), "other")).toBe(
      true,
    );
  });

  it("refuses the other modifier alongside, Shift, Alt and another key", () => {
    expect(isPaletteKey(press({ metaKey: true, ctrlKey: true }), "apple")).toBe(
      false,
    );
    expect(isPaletteKey(press({ metaKey: true, ctrlKey: true }), "other")).toBe(
      false,
    );
    expect(
      isPaletteKey(press({ ctrlKey: true, shiftKey: true }), "other"),
    ).toBe(false);
    expect(isPaletteKey(press({ ctrlKey: true, altKey: true }), "other")).toBe(
      false,
    );
    expect(isPaletteKey(press({ ctrlKey: true, key: "j" }), "other")).toBe(
      false,
    );
    expect(isPaletteKey(press(), "other")).toBe(false);
  });

  it("accepts the K position on a layout whose key for it is not a Latin letter", () => {
    expect(
      isPaletteKey(press({ key: "л", code: "KeyK", ctrlKey: true }), "other"),
    ).toBe(true);
    expect(
      isPaletteKey(press({ key: "ك", code: "KeyK", metaKey: true }), "apple"),
    ).toBe(true);
  });

  it("does not take the K position for K when the layout puts another Latin letter there", () => {
    expect(
      isPaletteKey(press({ key: "v", code: "KeyK", ctrlKey: true }), "other"),
    ).toBe(false);
  });

  it("does not take another position for K because its key is not a Latin letter", () => {
    expect(
      isPaletteKey(press({ key: "л", code: "KeyL", ctrlKey: true }), "other"),
    ).toBe(false);
    expect(isPaletteKey(press({ key: "Dead", ctrlKey: true }), "other")).toBe(
      false,
    );
  });

  it("refuses an event with no key, as a browser's autofill sends", () => {
    const keyless = { ...press({ ctrlKey: true }), key: undefined };
    expect(isPaletteKey(keyless as unknown as PaletteKeyEvent, "other")).toBe(
      false,
    );
  });

  it("refuses a key during IME composition", () => {
    expect(
      isPaletteKey(press({ ctrlKey: true, isComposing: true }), "other"),
    ).toBe(false);
    expect(
      isPaletteKey(press({ ctrlKey: true, isComposing: false }), "other"),
    ).toBe(true);
  });

  it("leaves the map shortcuts as they are: Ctrl+K and Meta+K are not map keys", () => {
    expect(mapKeyAction(press({ ctrlKey: true }))).toBeNull();
    expect(mapKeyAction(press({ metaKey: true }))).toBeNull();
  });
});
