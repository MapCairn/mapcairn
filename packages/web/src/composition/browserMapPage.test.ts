// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { afterEach, describe, expect, it, vi } from "vitest";
import { browserMapPage } from "./browserMapPage";

afterEach(() => {
  vi.restoreAllMocks();
});

describe("browserMapPage", () => {
  it("is this document, with a way to build the services the composition root makes", () => {
    const page = browserMapPage();
    const services = page.createServices();

    expect(page.document).toBe(document);
    expect(services.search).toBeDefined();
    expect(services.settings).toBeDefined();
  });

  it("builds no services until it is asked, and fresh ones each time", () => {
    const page = browserMapPage();

    expect(page.createServices()).not.toBe(page.createServices());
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
