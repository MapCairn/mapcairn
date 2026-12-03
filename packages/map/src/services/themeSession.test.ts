// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { createFakeServices } from "@mapcairn/core";
import { describe, expect, it, vi } from "vitest";
import { createThemeSession } from "./themeSession";

function made() {
  const services = createFakeServices();
  return { services, session: createThemeSession(services) };
}

describe("the theme session", () => {
  it("resolves the system theme while the choice is system", () => {
    const { services, session } = made();
    services.fakes.theme.setSystemTheme("dark");
    expect(session.getSnapshot()).toEqual({
      choice: "system",
      resolved: "dark",
    });
  });

  it("applies nothing until it is started", () => {
    const { services } = made();
    expect(services.fakes.theme.appliedTheme).toBeNull();
  });

  it("applies the resolved theme when it starts", () => {
    const { services, session } = made();
    services.fakes.theme.setSystemTheme("dark");
    session.start();
    expect(services.fakes.theme.appliedTheme).toBe("dark");
  });

  it("follows the system only while the choice is system", () => {
    const { services, session } = made();
    session.start();
    services.fakes.theme.setSystemTheme("dark");
    expect(session.getSnapshot().resolved).toBe("dark");
    expect(services.fakes.theme.appliedTheme).toBe("dark");
    services.settings.set({ theme: "light" });
    expect(session.getSnapshot().resolved).toBe("light");
    services.fakes.theme.setSystemTheme("light");
    services.fakes.theme.setSystemTheme("dark");
    expect(session.getSnapshot().resolved).toBe("light");
    expect(services.fakes.theme.appliedTheme).toBe("light");
  });

  it("applies once for each change of the resolved theme", () => {
    const { services, session } = made();
    const apply = vi.spyOn(services.fakes.theme, "apply");
    session.start();
    expect(apply).toHaveBeenCalledTimes(1);
    services.settings.set({ units: "imperial" });
    expect(apply).toHaveBeenCalledTimes(1);
    services.settings.set({ theme: "dark" });
    expect(apply).toHaveBeenCalledTimes(2);
  });

  it("tells its readers of a change, and not of one that changes nothing", () => {
    const { services, session } = made();
    const listener = vi.fn();
    session.subscribe(listener);
    services.settings.set({ units: "imperial" });
    expect(listener).not.toHaveBeenCalled();
    services.settings.set({ theme: "dark" });
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it("hands readers the same snapshot until something changes", () => {
    const { services, session } = made();
    const first = session.getSnapshot();
    expect(session.getSnapshot()).toBe(first);
    services.settings.set({ theme: "dark" });
    expect(session.getSnapshot()).not.toBe(first);
  });

  it("stops following when a reader and the start are let go", () => {
    const { services, session } = made();
    const listener = vi.fn();
    const stopReading = session.subscribe(listener);
    const stop = session.start();
    stopReading();
    stop();
    services.fakes.theme.setSystemTheme("dark");
    services.settings.set({ theme: "dark" });
    expect(listener).not.toHaveBeenCalled();
    expect(services.fakes.theme.appliedTheme).toBe("light");
  });
});
