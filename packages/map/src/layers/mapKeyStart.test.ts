// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { describe, expect, it } from "vitest";
import { mapKeyStart } from "./mapKeyStart";

const DESKTOP = { width: 1280, height: 720 };
const PHONE = { width: 390, height: 844 };
const PHONE_ON_ITS_SIDE = { width: 844, height: 390 };
const UNMEASURED = { width: 0, height: 0 };

describe("mapKeyStart", () => {
  it("opens on a screen that is not a phone and minimises on one, upright or on its side", () => {
    expect(mapKeyStart(undefined, DESKTOP).minimised).toBe(false);
    expect(mapKeyStart(undefined, PHONE).minimised).toBe(true);
    expect(mapKeyStart(undefined, PHONE_ON_ITS_SIDE).minimised).toBe(true);
  });

  it("follows the host's choice over the screen", () => {
    expect(mapKeyStart(false, PHONE).minimised).toBe(false);
    expect(mapKeyStart(true, DESKTOP).minimised).toBe(true);
  });

  it("is settled once the screen has been measured, or at once when the host chose", () => {
    expect(mapKeyStart(undefined, UNMEASURED).settled).toBe(false);
    expect(mapKeyStart(undefined, DESKTOP).settled).toBe(true);
    expect(mapKeyStart(true, UNMEASURED).settled).toBe(true);
    expect(mapKeyStart(false, UNMEASURED).settled).toBe(true);
  });

  it("guesses minimised before the screen is measured, as the chrome does", () => {
    expect(mapKeyStart(undefined, UNMEASURED).minimised).toBe(true);
  });
});
