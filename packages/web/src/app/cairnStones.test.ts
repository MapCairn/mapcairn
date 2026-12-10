// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { MARK_HALO_WIDTH, MARK_VIEW_BOX, STONES } from "./cairnStones";

/** The stones' outlines in a brand file, bottom first. */
function stonesIn(file: string): string[] {
  const text = readFileSync(
    resolve(import.meta.dirname, "../../../../docs/brand", file),
    "utf8",
  );
  const svg = new DOMParser().parseFromString(text, "image/svg+xml");
  return [...svg.querySelectorAll("polygon.stone")].map(
    (polygon) => polygon.getAttribute("points") ?? "",
  );
}

describe("the cairn's stones", () => {
  it("are the master's, in docs/brand/logo-mark.svg, with no offset", () => {
    expect(STONES.map(({ points }) => points)).toEqual(
      stonesIn("logo-mark.svg"),
    );
  });

  it("are the shapes of the light and dark copies of the master", () => {
    for (const file of ["logo-mark-light.svg", "logo-mark-dark.svg"]) {
      expect(stonesIn(file), file).toEqual(stonesIn("logo-mark.svg"));
    }
  });

  it("fit the view box with their halo, and no more", () => {
    const corners = STONES.flatMap(({ points }) =>
      points.split(" ").map((pair) => pair.split(",").map(Number)),
    );
    const xs = corners.map(([x = 0]) => x);
    const ys = corners.map(([, y = 0]) => y);
    const pad = MARK_HALO_WIDTH / 2;
    const left = Math.min(...xs) - pad;
    const top = Math.min(...ys) - pad;
    expect(MARK_VIEW_BOX).toBe(
      [
        left,
        top,
        Math.max(...xs) + pad - left,
        Math.max(...ys) + pad - top,
      ].join(" "),
    );
  });
});
