// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { afterEach, describe, expect, it, vi } from "vitest";
import { browserHostPage } from "./browserHostPage";

afterEach(() => {
  vi.restoreAllMocks();
  localStorage.clear();
});

describe("browserHostPage", () => {
  it("is this document", () => {
    expect(browserHostPage().document).toBe(document);
  });

  it("reads the language the device stored, one the host offers", () => {
    localStorage.setItem("mapcairn:language", JSON.stringify("af"));

    expect(browserHostPage().resolveLanguage()).toBe("af");
  });

  it("reloads through the session history", () => {
    const go = vi.spyOn(window.history, "go").mockImplementation(() => {});

    browserHostPage().reload();

    expect(go).toHaveBeenCalledExactlyOnceWith(0);
  });

  it("reports uncaught errors until it is told to stop", () => {
    const stop = browserHostPage().installErrorReporting();

    expect(stop).toBeTypeOf("function");
    stop();
  });
});
