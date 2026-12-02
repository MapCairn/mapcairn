// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { FakeFileOpener, FakeFileSaver, type Services } from "@mapcairn/core";
import { describe, expect, it } from "vitest";
import { sheetServicesOf } from "./sheetServices";

const saver = new FakeFileSaver();
const opener = new FakeFileOpener();
const none = new Set<keyof Services>();

describe("the sheet's services", () => {
  it("hands over the page's file saver", () => {
    expect(
      sheetServicesOf({ fileSaver: saver, fileOpener: opener }, none).saver,
    ).toBe(saver);
  });

  it("offers an import only where the page gave a file opener", () => {
    expect(
      sheetServicesOf({ fileSaver: saver, fileOpener: opener }, none).canImport,
    ).toBe(true);
    expect(
      sheetServicesOf({ fileSaver: saver, fileOpener: undefined }, none)
        .canImport,
    ).toBe(false);
  });

  it.each([
    [[], true],
    [["clipboard"], false],
    [["url"], false],
    [["search"], true],
  ] as const)("offers a link with %j standing in: %s", (standIns, offered) => {
    expect(
      sheetServicesOf(
        { fileSaver: saver, fileOpener: opener },
        new Set<keyof Services>(standIns),
      ).canCopyLink,
    ).toBe(offered);
  });
});
