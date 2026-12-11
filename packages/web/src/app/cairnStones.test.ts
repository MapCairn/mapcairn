// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import {
  MARK_HALO_WIDTH,
  MARK_SHIFT_Y,
  MARK_STONE_WIDTH,
  MARK_VIEW_BOX,
  STONES,
} from "./cairnStones";

/** One stone as a brand file draws it: its outline, offset and stroke width. */
interface DrawnStone {
  readonly points: string;
  readonly offset: string | undefined;
  readonly width: number;
}

/** The stones in a brand file, bottom first, with the offset of the group each sits in. */
function stonesIn(file: string): DrawnStone[] {
  const text = readFileSync(
    resolve(import.meta.dirname, "../../../../docs/brand", file),
    "utf8",
  );
  const svg = new DOMParser().parseFromString(text, "image/svg+xml");
  return [...svg.querySelectorAll("polygon.stone")].map((polygon) => ({
    points: polygon.getAttribute("points") ?? "",
    offset: polygon.parentElement?.getAttribute("transform") ?? undefined,
    width: Number(polygon.getAttribute("stroke-width")),
  }));
}

/** The offset of a stone as a pair of numbers. */
function offsetOf(offset: string | undefined): [number, number] {
  const [dx = 0, dy = 0] = (offset?.match(/-?\d+(?:\.\d+)?/g) ?? []).map(
    Number,
  );
  return [dx, dy];
}

describe("the cairn's stones", () => {
  it("are the master's, in docs/brand/logo-mark.svg, with their offsets", () => {
    expect(STONES).toEqual(
      stonesIn("logo-mark.svg").map(({ points, offset }) =>
        offset ? { points, offset } : { points },
      ),
    );
  });

  it("are the shapes of the light and dark copies of the master", () => {
    for (const file of ["logo-mark-light.svg", "logo-mark-dark.svg"]) {
      expect(stonesIn(file), file).toEqual(stonesIn("logo-mark.svg"));
    }
  });

  it("have the stroke width the master draws them with", () => {
    for (const { width } of stonesIn("logo-mark.svg")) {
      expect(width).toBe(MARK_STONE_WIDTH);
    }
  });

  it("fit the view box with their halo, and no more", () => {
    const corners = STONES.flatMap(({ points, offset }) => {
      const [dx, dy] = offsetOf(offset);
      return points.split(" ").map((pair) => {
        const [x = 0, y = 0] = pair.split(",").map(Number);
        return [x + dx, y + dy + MARK_SHIFT_Y];
      });
    });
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
