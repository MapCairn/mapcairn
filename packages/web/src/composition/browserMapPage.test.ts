// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { afterEach, describe, expect, it, vi } from "vitest";
import { browserMapPage } from "./browserMapPage";

afterEach(() => {
  vi.restoreAllMocks();
});

describe("browserMapPage", () => {
  it("is this document, over services the composition root built", () => {
    const page = browserMapPage();

    expect(page.document).toBe(document);
    expect(page.services.search).toBeDefined();
    expect(page.services.settings).toBeDefined();
  });

  it("builds fresh services for each page it is asked for", () => {
    expect(browserMapPage().services).not.toBe(browserMapPage().services);
  });

  it("defines the map element, and may be asked again", () => {
    const page = browserMapPage();

    page.defineElement();
    page.defineElement();

    expect(customElements.get("mapcairn-map")).toBeDefined();
  });

  it("reloads through the session history", () => {
    const go = vi.spyOn(window.history, "go").mockImplementation(() => {});

    browserMapPage().reload();

    expect(go).toHaveBeenCalledExactlyOnceWith(0);
  });

  it("reports uncaught errors until it is told to stop", () => {
    const stop = browserMapPage().installErrorReporting();

    expect(stop).toBeTypeOf("function");
    stop();
  });
});
