// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

describe("page error reporting", () => {
  let sendBeacon: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    vi.resetModules();
    sendBeacon = vi.fn().mockReturnValue(true);
    vi.stubGlobal("navigator", { ...navigator, sendBeacon });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("sends an error reaching the window once, however often it is raised", async () => {
    const { installErrorReporting } = await import("./errorReporting");
    const uninstall = installErrorReporting();
    const error = new Error("script failed");

    for (let count = 0; count < 2; count += 1) {
      const event = new Event("error") as ErrorEvent;
      Object.defineProperty(event, "error", { value: error });
      window.dispatchEvent(event);
    }
    uninstall();

    expect(sendBeacon).toHaveBeenCalledTimes(1);
  });
});
