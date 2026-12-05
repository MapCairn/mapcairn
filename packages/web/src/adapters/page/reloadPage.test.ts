// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { afterEach, describe, expect, it, vi } from "vitest";
import { reloadPage } from "./reloadPage";

afterEach(() => {
  vi.restoreAllMocks();
});

describe("reloadPage", () => {
  it("goes to the current entry of the session history, which reloads the page", () => {
    const go = vi.spyOn(window.history, "go").mockImplementation(() => {});

    reloadPage();

    expect(go).toHaveBeenCalledExactlyOnceWith(0);
  });
});
