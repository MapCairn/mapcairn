// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { describe, expect, it } from "vitest";
import {
  isLandscapeBox,
  isShortBox,
  LANDSCAPE_BOX_MAX_HEIGHT,
  LANDSCAPE_BOX_MIN_WIDTH,
  SHORT_BOX_MAX_HEIGHT,
} from "./chromeBox";

const measured = (width: number, height: number) => ({
  measured: true,
  width,
  height,
});

describe("isShortBox", () => {
  it("is true up to and including the short height, whatever the page around the box", () => {
    expect(isShortBox(measured(600, 300))).toBe(true);
    expect(isShortBox(measured(390, SHORT_BOX_MAX_HEIGHT))).toBe(true);
    expect(isShortBox(measured(390, SHORT_BOX_MAX_HEIGHT + 1))).toBe(false);
    expect(isShortBox(measured(1280, 900))).toBe(false);
  });

  it("is false before the first measurement, when the box has no size to judge", () => {
    expect(isShortBox({ measured: false, width: 0, height: 0 })).toBe(false);
  });
});

describe("isLandscapeBox", () => {
  it("needs a low and a wide box", () => {
    expect(isLandscapeBox(measured(844, 390))).toBe(true);
    expect(
      isLandscapeBox(
        measured(LANDSCAPE_BOX_MIN_WIDTH, LANDSCAPE_BOX_MAX_HEIGHT),
      ),
    ).toBe(true);
    expect(
      isLandscapeBox(
        measured(LANDSCAPE_BOX_MIN_WIDTH - 1, LANDSCAPE_BOX_MAX_HEIGHT),
      ),
    ).toBe(false);
    expect(
      isLandscapeBox(
        measured(LANDSCAPE_BOX_MIN_WIDTH, LANDSCAPE_BOX_MAX_HEIGHT + 1),
      ),
    ).toBe(false);
  });

  it("is false before the first measurement", () => {
    expect(isLandscapeBox({ measured: false, width: 0, height: 0 })).toBe(
      false,
    );
  });
});
