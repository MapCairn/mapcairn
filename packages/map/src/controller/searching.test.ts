// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { describe, expect, it } from "vitest";
import { testController } from "./controllerTestHarness";

describe("searchFor", () => {
  it("holds the request in the state, with nothing open to start with", () => {
    const { controller } = testController();

    expect(controller.getState().searchRequest).toBeNull();
    controller.searchFor("Paris");

    expect(controller.getState().searchRequest).toMatchObject({
      text: "Paris",
    });
  });

  it("gives each request its own identity, so the same text asked twice is two requests", () => {
    const { controller } = testController();
    controller.searchFor("Paris");
    const first = controller.getState().searchRequest;

    controller.searchFor("Paris");

    expect(controller.getState().searchRequest).not.toBe(first);
    expect(controller.getState().searchRequest?.id).not.toBe(first?.id);
  });

  it("is dropped once the box has taken it", () => {
    const { controller } = testController();
    controller.searchFor("Paris");
    const request = controller.getState().searchRequest;

    controller.searchTaken(request?.id ?? -1);

    expect(controller.getState().searchRequest).toBeNull();
  });

  it("leaves a newer request when an older one is reported taken", () => {
    const { controller } = testController();
    controller.searchFor("Paris");
    const older = controller.getState().searchRequest;
    controller.searchFor("Rome");

    controller.searchTaken(older?.id ?? -1);

    expect(controller.getState().searchRequest).toMatchObject({
      text: "Rome",
    });
  });

  it("opens the search surface in place of a sheet, as focusing the box does", () => {
    const { controller } = testController();
    controller.toggleSettings();
    expect(controller.getState().sheetOpen).toBe(true);

    controller.searchFor("Paris");

    expect(controller.getState().surface.surface).toBe("search");
    expect(controller.getState().sheetOpen).toBe(false);
  });

  it("leaves drawing open, as focusing the box does", () => {
    const { controller } = testController();
    controller.openDraw();

    controller.searchFor("Paris");

    expect(controller.getState().drawing).toBe(true);
    expect(controller.getState().searchRequest).toMatchObject({
      text: "Paris",
    });
  });

  it("writes nothing to the link, the settings or the saved view", () => {
    const { controller, services } = testController();
    const writes = services.fakes.url.writes.length;
    const settings = services.settings.get();

    controller.searchFor("Paris");
    controller.searchTaken(controller.getState().searchRequest?.id ?? -1);

    expect(services.fakes.url.writes).toHaveLength(writes);
    expect(services.settings.get()).toBe(settings);
  });
});
