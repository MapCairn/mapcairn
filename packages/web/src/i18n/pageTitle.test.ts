// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { describe, expect, it } from "vitest";
import { composeTitle, englishTitle, type PageTitleHandle } from "./pageTitle";

const MAP: PageTitleHandle = { titleKey: "host.title.map", brand: "first" };
const PRIVACY: PageTitleHandle = { titleKey: "privacy.title", brand: "last" };

describe("composeTitle", () => {
  it("puts the product name where the route says", () => {
    expect(composeTitle("Interactive map", "first")).toBe(
      "MapCairn | Interactive map",
    );
    expect(composeTitle("Privacy policy", "last")).toBe(
      "Privacy policy | MapCairn",
    );
  });
});

describe("englishTitle", () => {
  it("gives the titles the site has always had", () => {
    expect(englishTitle(MAP)).toBe("MapCairn | Interactive map");
    expect(englishTitle(PRIVACY)).toBe("Privacy policy | MapCairn");
  });
});
