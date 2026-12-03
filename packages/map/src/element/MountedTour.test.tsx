// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { createFakeServices, type MapEngineError } from "@mapcairn/core";
import { renderHook } from "@testing-library/react";
import type { ReactElement } from "react";
import { describe, expect, it, vi } from "vitest";
import { createFocusTargets } from "../chrome/focusTargets";
import type { MapController, TourView } from "../controller/types";
import type { TourCardProps } from "../tools";
import { useMountedTour } from "./MountedTour";
import type { MountTour, MountTourStep } from "./types";

const STEPS: readonly MountTourStep[] = [
  {
    id: "search",
    heading: "Find a place",
    text: "Type a place.",
    advance: { kind: "surface", surface: "search" },
  },
];
const TOUR: MountTour = {
  version: 1,
  welcome: { heading: "New here?", text: "A tour.", announcement: "A tour." },
  ending: { heading: "Done", text: "That is it." },
  steps: STEPS,
};
const VIEW: TourView = {
  state: { status: "welcome", step: 0 },
  step: null,
  focusRequest: 0,
};
const FAILED = { reason: "no-webgl" } as unknown as MapEngineError;

function tourParts(
  map: { loading: boolean; error: MapEngineError | null },
  hidden = false,
) {
  const services = createFakeServices();
  const controller = {
    startTour: vi.fn(),
    takeTour: vi.fn(),
    nextTourStep: vi.fn(),
    skipTour: vi.fn(),
    closeTour: vi.fn(),
  } as unknown as MapController;
  return renderHook(() =>
    useMountedTour(
      controller,
      createFocusTargets(vi.fn()),
      VIEW,
      TOUR,
      {
        messages: services.messages,
        announce: vi.fn(),
        reducedMotion: false,
        hidden,
      },
      map,
    ),
  ).result.current;
}

describe("useMountedTour", () => {
  it("offers the card once the map is there, from the map state it is given", () => {
    expect(tourParts({ loading: false, error: null }).card).not.toBeNull();
  });

  it("tells the card whether its slot is hidden", () => {
    const { card } = tourParts({ loading: false, error: null }, true);

    expect((card as ReactElement<TourCardProps>).props.hidden).toBe(true);
  });

  it("leaves the card out while the map is loading", () => {
    expect(tourParts({ loading: true, error: null }).card).toBeNull();
  });

  it("leaves the card out when the map cannot run", () => {
    expect(tourParts({ loading: false, error: FAILED }).card).toBeNull();
  });
});
