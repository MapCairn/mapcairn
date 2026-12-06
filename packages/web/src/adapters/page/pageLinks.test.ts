// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { afterEach, describe, expect, it, vi } from "vitest";
import { goToPage, openPageInNewTab } from "./pageLinks";

afterEach(() => {
  vi.restoreAllMocks();
});

describe("goToPage", () => {
  it("leaves this page for the address, in this tab", () => {
    const assign = vi.fn();
    vi.stubGlobal("location", { assign });

    goToPage("/privacy");

    expect(assign).toHaveBeenCalledExactlyOnceWith("/privacy");
    vi.unstubAllGlobals();
  });
});

describe("openPageInNewTab", () => {
  it("opens the address in a new tab that cannot reach this page or learn where it came from", () => {
    const open = vi.spyOn(window, "open").mockReturnValue(null);

    openPageInNewTab("https://example.com/source");

    expect(open).toHaveBeenCalledExactlyOnceWith(
      "https://example.com/source",
      "_blank",
      "noopener,noreferrer",
    );
  });
});
