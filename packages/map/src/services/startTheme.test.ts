// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { createFakeServices } from "@mapcairn/core";
import { describe, expect, it, vi } from "vitest";
import { startTheme } from "./startTheme";

describe("showing the theme", () => {
  it("applies nothing until it is started", () => {
    const services = createFakeServices();
    expect(services.fakes.theme.appliedTheme).toBeNull();
  });

  it("applies the system's theme when it starts, while the choice is system", () => {
    const services = createFakeServices();
    services.fakes.theme.setSystemTheme("dark");
    startTheme(services);
    expect(services.fakes.theme.appliedTheme).toBe("dark");
  });

  it("follows the system only while the choice is system", () => {
    const services = createFakeServices();
    startTheme(services);
    services.fakes.theme.setSystemTheme("dark");
    expect(services.fakes.theme.appliedTheme).toBe("dark");
    services.settings.set({ theme: "light" });
    expect(services.fakes.theme.appliedTheme).toBe("light");
    services.fakes.theme.setSystemTheme("light");
    services.fakes.theme.setSystemTheme("dark");
    expect(services.fakes.theme.appliedTheme).toBe("light");
  });

  it("applies once for each change of the theme it resolves to", () => {
    const services = createFakeServices();
    const apply = vi.spyOn(services.fakes.theme, "apply");
    startTheme(services);
    expect(apply).toHaveBeenCalledTimes(1);
    services.settings.set({ units: "imperial" });
    expect(apply).toHaveBeenCalledTimes(1);
    services.settings.set({ theme: "dark" });
    expect(apply).toHaveBeenCalledTimes(2);
  });

  it("stops following when it is stopped", () => {
    const services = createFakeServices();
    const stop = startTheme(services);
    stop();
    services.fakes.theme.setSystemTheme("dark");
    services.settings.set({ theme: "dark" });
    expect(services.fakes.theme.appliedTheme).toBe("light");
  });
});
