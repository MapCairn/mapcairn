// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { describe, expect, it } from "vitest";
import { slotParts } from "./slotParts";

describe("slotParts", () => {
  it("splits a sentence into its text and its slots, in order", () => {
    expect(slotParts("{a}, {b} left")).toEqual([
      { text: "" },
      { slot: "a" },
      { text: ", " },
      { slot: "b" },
      { text: " left" },
    ]);
  });

  it("drops the isolate controls a right-to-left catalogue puts around a slot", () => {
    expect(slotParts("x ⁨{a}⁩ y")).toEqual([
      { text: "x " },
      { slot: "a" },
      { text: " y" },
    ]);
  });

  it("keeps a sentence with no slot as one piece of text", () => {
    expect(slotParts("No figures")).toEqual([{ text: "No figures" }]);
  });

  it("keeps an isolate control that is not around a slot", () => {
    expect(slotParts("⁨plain⁩")).toEqual([{ text: "⁨plain⁩" }]);
  });

  it("keeps adjacent slots apart, with empty text between them", () => {
    expect(slotParts("{a}{b}")).toEqual([
      { text: "" },
      { slot: "a" },
      { text: "" },
      { slot: "b" },
      { text: "" },
    ]);
  });

  it("returns one empty piece of text for an empty string", () => {
    expect(slotParts("")).toEqual([{ text: "" }]);
  });

  it("names a slot each time it appears", () => {
    expect(slotParts("{a} or {a}")).toEqual([
      { text: "" },
      { slot: "a" },
      { text: " or " },
      { slot: "a" },
      { text: "" },
    ]);
  });
});
