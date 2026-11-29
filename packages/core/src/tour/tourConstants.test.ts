// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { describe, expectTypeOf, it } from "vitest";
import {
  FOCUS_TARGETS,
  type FocusTarget,
  SHEET_SECTIONS,
  type SheetSection,
  SURFACE_KINDS,
  type SurfaceKind,
} from "../surface/surface";
import {
  TOUR_ADVANCE_KINDS,
  TOUR_SIDES,
  type TourAdvance,
  type TourStep,
} from "./tour";

/**
 * The lists that validate data naming a surface, a section, a control, a way a
 * step ends or a side hold every member of the union they stand for, and no
 * other. The assertions are of types, so `npm run typecheck` is what fails when
 * a union gains a member the list lacks.
 */
describe("the lists that stand for the tour's unions", () => {
  it("name every member of each union", () => {
    expectTypeOf<(typeof SURFACE_KINDS)[number]>().toEqualTypeOf<SurfaceKind>();
    expectTypeOf<
      (typeof SHEET_SECTIONS)[number]
    >().toEqualTypeOf<SheetSection>();
    expectTypeOf<(typeof FOCUS_TARGETS)[number]>().toEqualTypeOf<FocusTarget>();
    expectTypeOf<(typeof TOUR_ADVANCE_KINDS)[number]>().toEqualTypeOf<
      TourAdvance["kind"]
    >();
    expectTypeOf<(typeof TOUR_SIDES)[number]>().toEqualTypeOf<
      NonNullable<TourStep["side"]>
    >();
  });

  it("hold no member twice", () => {
    for (const list of [
      SURFACE_KINDS,
      SHEET_SECTIONS,
      FOCUS_TARGETS,
      TOUR_ADVANCE_KINDS,
      TOUR_SIDES,
    ] as readonly (readonly string[])[]) {
      if (new Set(list).size !== list.length) {
        throw new Error(`a list repeats a member: ${list.join(", ")}`);
      }
    }
  });
});
