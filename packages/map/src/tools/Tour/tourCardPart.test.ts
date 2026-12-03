// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { describe, expect, it, vi } from "vitest";
import type { TourCardElement } from "./TourCardElement";
import type { TourCardContent } from "./tourCardContent";
import { tourCardPart } from "./tourCardPart";

describe("tourCardPart.configure", () => {
  it("hands the card what it shows and one callback for each thing a person can do", () => {
    const card = {} as TourCardElement;
    const content = { heading: "Welcome" } as unknown as TourCardContent;
    const take = vi.fn();
    const next = vi.fn();
    const dismiss = vi.fn();

    tourCardPart.configure(card, { content, take, next, dismiss });

    expect(card.content).toBe(content);
    card.take?.();
    card.next?.();
    card.dismiss?.();
    expect([take, next, dismiss].map((fn) => fn.mock.calls.length)).toEqual([
      1, 1, 1,
    ]);
  });
});
