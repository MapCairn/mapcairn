// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { describe, expect, it } from "vitest";
import { testController } from "./controllerTestHarness";

const PLACE = { lat: -34, lng: 18.5 };

describe("the pin card and the panel", () => {
  it("goes back from the card to the panel at its Pin section, at the same detent", () => {
    const { controller } = testController();
    controller.dropPin(PLACE);
    controller.setDetent("full");

    controller.leavePin();

    expect(controller.getState()).toMatchObject({
      pin: PLACE,
      sheetOpen: true,
      sheetSection: "pin",
      sheetDetent: "full",
      mapOptionsOpen: true,
    });
  });

  it("shows the card again from the panel, and asks for focus on it", () => {
    const { controller, reader } = testController();
    controller.dropPin(PLACE);
    controller.leavePin();
    const said = reader.said.length;

    controller.showPin();

    expect(controller.getState()).toMatchObject({
      sheetSection: "pin",
      mapOptionsOpen: false,
      pinFocusRequest: 2,
    });
    expect(controller.getState().surface.surface).toBe("pin");
    expect(reader.said).toHaveLength(said);
  });

  it("shows no card while there is no pin", () => {
    const { controller } = testController();

    controller.showPin();

    expect(controller.getState().sheetOpen).toBe(false);
  });
});
