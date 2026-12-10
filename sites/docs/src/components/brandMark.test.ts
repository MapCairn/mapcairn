// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { MARK_VIEW_BOX, STONES } from "./BrandMark";

/** The reference site's stones, the master in `docs/brand/logo-mark.svg`. */
const host = readFileSync(
  new URL("../../../../packages/web/src/app/cairnStones.ts", import.meta.url),
  "utf8",
).replace(/\s+/g, " ");

it("draws the stones the reference site draws", () => {
  for (const { points } of STONES) {
    expect(host).toContain(`points: "${points}"`);
  }
  expect((host.match(/points: "/g) ?? []).length).toBe(STONES.length);
});

it("frames them with the reference site's view box", () => {
  expect(host).toContain(`MARK_VIEW_BOX = "${MARK_VIEW_BOX}"`);
});
