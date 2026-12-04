// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { describe, expect, it } from "vitest";
import { createIdFactory } from "./idFactory";

describe("createIdFactory", () => {
  it("starts every id with its prefix and names it, and never gives one out twice", () => {
    const ids = createIdFactory();

    const issued = [ids.next("sheet"), ids.next("sheet"), ids.next("key")];

    expect(issued.every((id) => id.startsWith(ids.prefix))).toBe(true);
    expect(issued[2]).toContain("key");
    expect(new Set(issued).size).toBe(3);
  });

  it("gives two factories different prefixes, so the same name in two maps is two ids", () => {
    const first = createIdFactory();
    const second = createIdFactory();

    expect(first.prefix).not.toBe(second.prefix);
    expect(first.next("sheet")).not.toBe(second.next("sheet"));
  });

  it("makes ids that are safe in an id attribute and a selector", () => {
    const id = createIdFactory().next("credits");

    expect(id).toMatch(/^[a-z][a-z0-9-]*$/);
  });
});
