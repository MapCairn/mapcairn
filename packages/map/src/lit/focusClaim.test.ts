// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { afterEach, describe, expect, it } from "vitest";
import { FocusClaim } from "./focusClaim";

afterEach(() => {
  document.body.replaceChildren();
});

const nothing = () => document.body;

describe("FocusClaim", () => {
  it("is not settled when focus was never had", () => {
    expect(new FocusClaim().settle(false, nothing)).toBe(false);
  });

  it("is settled once focus was had and has been left with nothing", () => {
    const claim = new FocusClaim();
    claim.gained();

    expect(claim.settle(false, nothing)).toBe(true);
  });

  it("is settled when focus has no element at all", () => {
    const claim = new FocusClaim();
    claim.gained();

    expect(claim.settle(false, () => null)).toBe(true);
  });

  it("is not settled when focus has been taken by something else", () => {
    const claim = new FocusClaim();
    const other = document.createElement("button");
    claim.gained();

    expect(claim.settle(false, () => other)).toBe(false);
  });

  it("is settled by the other claim alone, which is a press that moved no focus", () => {
    expect(new FocusClaim().settle(true, nothing)).toBe(true);
  });

  it("is not settled by the other claim when something else has focus", () => {
    const other = document.createElement("button");

    expect(new FocusClaim().settle(true, () => other)).toBe(false);
  });

  it("is spent by a settle, so the next one is not settled", () => {
    const claim = new FocusClaim();
    claim.gained();
    claim.settle(false, nothing);

    expect(claim.settle(false, nothing)).toBe(false);
  });

  it("is spent by a settle even when focus had gone elsewhere", () => {
    const claim = new FocusClaim();
    const other = document.createElement("button");
    claim.gained();
    claim.settle(false, () => other);

    expect(claim.settle(false, nothing)).toBe(false);
  });

  it("is ended by a person moving on", () => {
    const claim = new FocusClaim();
    claim.gained();
    claim.lost();

    expect(claim.settle(false, nothing)).toBe(false);
  });

  it("is kept by a blur that comes while the thing that had focus is being drawn away", () => {
    const claim = new FocusClaim();
    claim.gained();
    claim.during(() => claim.lost());

    expect(claim.settle(false, nothing)).toBe(true);
  });

  it("ends the claim again for a blur after the drawing is over, and when the drawing throws", () => {
    const claim = new FocusClaim();
    claim.gained();
    expect(() =>
      claim.during(() => {
        throw new Error("draw failed");
      }),
    ).toThrow("draw failed");
    claim.lost();

    expect(claim.settle(false, nothing)).toBe(false);
  });

  it("reads the page's own focus when none is given", () => {
    const claim = new FocusClaim();
    const button = document.createElement("button");
    document.body.append(button);
    claim.gained();
    button.focus();

    expect(claim.settle(false)).toBe(false);

    claim.gained();
    button.blur();

    expect(claim.settle(false)).toBe(true);
  });
});
