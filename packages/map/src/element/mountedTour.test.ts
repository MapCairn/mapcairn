// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { createFakeServices, type MapEngineError } from "@mapcairn/core";
import { describe, expect, it, vi } from "vitest";
import { createFocusTargets } from "../chrome/focusTargets";
import type { MapController, TourView } from "../controller/types";
import { mountedTour } from "./mountedTour";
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

function tourParts(map: { loading: boolean; error: MapEngineError | null }) {
  const services = createFakeServices();
  const controller = {
    startTour: vi.fn(),
    takeTour: vi.fn(),
    nextTourStep: vi.fn(),
    skipTour: vi.fn(),
    closeTour: vi.fn(),
  } as unknown as MapController;
  return mountedTour(
    controller,
    createFocusTargets(vi.fn()),
    VIEW,
    TOUR,
    { messages: services.messages, announce: vi.fn(), reducedMotion: false },
    map,
  );
}

describe("mountedTour", () => {
  it("offers the card once the map is there, from the map state it is given", () => {
    expect(tourParts({ loading: false, error: null }).card).not.toBeNull();
  });

  it("leaves the card out while the map is loading", () => {
    expect(tourParts({ loading: true, error: null }).card).toBeNull();
  });

  it("leaves the card out when the map cannot run", () => {
    expect(tourParts({ loading: false, error: FAILED }).card).toBeNull();
  });
});

describe("what the tour gives the chrome", () => {
  const withView = (view: TourView, tour: MountTour | undefined) => {
    const services = createFakeServices();
    const controller = { startTour: vi.fn() } as unknown as MapController;
    return mountedTour(
      controller,
      createFocusTargets(vi.fn()),
      view,
      tour,
      { messages: services.messages, announce: vi.fn(), reducedMotion: false },
      { loading: false, error: null },
    );
  };

  it("holds the credits back while the tour is on, and not while it is off", () => {
    expect(withView(VIEW, TOUR).holdsCredits).toBe(true);
    expect(
      withView({ ...VIEW, state: { status: "off", step: 0 } }, TOUR)
        .holdsCredits,
    ).toBe(false);
  });

  it("offers nothing for a page with no tour", () => {
    expect(withView(VIEW, undefined)).toEqual({
      card: null,
      side: "start",
      holdsCredits: false,
      start: undefined,
    });
  });

  it("starts the tour from the controller", () => {
    expect(withView(VIEW, TOUR).start).toBeTypeOf("function");
  });
});
