// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import {
  createFakeServices,
  EN_GB_CATALOGUE,
  FakeMessageCatalogue,
  type LatLng,
} from "@mapcairn/core";
import { describe, expect, it, vi } from "vitest";
import type { DirectionsPanelElement } from "./DirectionsPanelElement";
import {
  createDirectionsPanelBinding,
  type DirectionsPanelInputs,
} from "./directionsPanelBinding";
import type { DirectionsView } from "./directionsView";

const PARIS: LatLng = { lat: 48.8566, lng: 2.3522 };

function fakeDirections(
  overrides: Partial<DirectionsView> = {},
): DirectionsView {
  return {
    stops: [],
    mode: "drive",
    state: { status: "idle" },
    result: null,
    canAddStop: true,
    addStop: vi.fn(),
    removeStop: vi.fn(),
    moveStop: vi.fn(),
    setMode: vi.fn(),
    requestRoute: vi.fn(),
    requestArea: vi.fn(),
    retry: vi.fn(),
    cancel: vi.fn(),
    clear: vi.fn(),
    ...overrides,
  } as DirectionsView;
}

function inputs(
  overrides: Partial<DirectionsPanelInputs> = {},
): DirectionsPanelInputs {
  return {
    directions: fakeDirections(),
    online: true,
    pin: null,
    headingLevel: 3,
    units: "metric",
    centre: () => null,
    direction: "ltr",
    reducedMotion: false,
    searchProvider: createFakeServices().search,
    hasPlaceSearch: true,
    ...overrides,
  };
}

const context = {
  headingId: "panel",
  messages: new FakeMessageCatalogue(),
  announce: () => {},
};

/** The binding only sets properties, so a bare object stands for the element. */
function drawn() {
  const binding = createDirectionsPanelBinding();
  const panel = {} as DirectionsPanelElement;
  const draw = (next: DirectionsPanelInputs, using = context) => {
    binding.draw(panel, next, using);
    return {
      content: panel.content,
      stopsWords: panel.stopsWords,
      searchWords: panel.searchWords,
      status: panel.status,
    };
  };
  return { panel, draw };
}

describe("createDirectionsPanelBinding", () => {
  it("hands the panel what it draws and what it reads", () => {
    const { panel, draw } = drawn();
    const getBias = () => undefined;
    const searchProvider = createFakeServices().search;
    const directions = fakeDirections({ mode: "walk" });
    draw(
      inputs({
        directions,
        headingLevel: 4,
        direction: "rtl",
        reducedMotion: true,
        searchProvider,
        getBias,
      }),
    );
    expect(panel.idPrefix).toBe("panel");
    expect(panel.headingLevel).toBe(4);
    expect(panel.state).toBe(directions.state);
    expect(panel.mode).toBe("walk");
    expect(panel.direction).toBe("rtl");
    expect(panel.reducedMotion).toBe(true);
    expect(panel.searchProvider).toBe(searchProvider);
    expect(panel.messages).toBe(context.messages);
    expect(panel.announce).toBe(context.announce);
    expect(panel.getBias).toBe(getBias);
  });

  it("passes every action on", () => {
    const { panel, draw } = drawn();
    const directions = fakeDirections();
    draw(inputs({ directions }));
    for (const name of [
      "moveStop",
      "removeStop",
      "addStop",
      "setMode",
      "requestRoute",
      "requestArea",
      "retry",
      "cancel",
      "clear",
    ] as const) {
      expect(panel[name]).toBe(directions[name]);
    }
  });

  it("shows the host's note in place of the default", () => {
    const { draw } = drawn();
    expect(draw(inputs()).content.note).toBe(
      EN_GB_CATALOGUE["tools.directions.note"],
    );
    expect(draw(inputs({ note: "Sent to Example." })).content.note).toBe(
      "Sent to Example.",
    );
  });

  it("offers no place search without a provider of its own", () => {
    const { draw } = drawn();
    expect(draw(inputs()).searchWords).not.toBeNull();
    expect(draw(inputs({ hasPlaceSearch: false })).searchWords).toBeNull();
  });

  it("hands over the same words while nothing they come from changes", () => {
    const { draw } = drawn();
    const first = inputs();
    const before = draw(first);
    const after = draw({ ...first, reducedMotion: true });
    expect(after.content).toBe(before.content);
    expect(after.stopsWords).toBe(before.stopsWords);
    expect(after.searchWords).toBe(before.searchWords);
    expect(after.status).toBe(before.status);
  });

  it("rebuilds every set of words for another catalogue", () => {
    const { draw } = drawn();
    const first = inputs();
    const before = draw(first);
    const after = draw(first, {
      ...context,
      messages: new FakeMessageCatalogue(),
    });
    expect(after.content).not.toBe(before.content);
    expect(after.stopsWords).not.toBe(before.stopsWords);
    expect(after.searchWords).not.toBe(before.searchWords);
    expect(after.status).not.toBe(before.status);
  });

  it.each<[string, Partial<DirectionsView>, LatLng | null]>([
    [
      "the stops change",
      { stops: [{ id: "a", position: PARIS, label: "Paris" }] },
      null,
    ],
    ["no more stops fit", { canAddStop: false }, null],
    ["a pin is dropped", {}, PARIS],
  ])("rebuilds the stops' words when %s", (_when, change, pin) => {
    const { draw } = drawn();
    const directions = fakeDirections();
    const before = draw(inputs({ directions }));
    const after = draw(
      inputs({ directions: { ...directions, ...change }, pin }),
    );
    expect(after.stopsWords).not.toBe(before.stopsWords);
  });

  it("rebuilds the status for another state or other units", () => {
    const { draw } = drawn();
    const first = inputs();
    const before = draw(first);
    const miles = draw({ ...first, units: "imperial" });
    expect(miles.status).not.toBe(before.status);
    const loading = draw({
      ...first,
      units: "imperial",
      directions: {
        ...first.directions,
        state: { status: "loading", request: "route" },
      } as DirectionsView,
    });
    expect(loading.status).not.toBe(miles.status);
  });

  it("adds a stop at the free centre of the map, read when asked", () => {
    const { panel, draw } = drawn();
    const directions = fakeDirections();
    let centre: LatLng | null = null;
    draw(inputs({ directions, centre: () => centre }));
    panel.addAtCentre?.();
    expect(directions.addStop).not.toHaveBeenCalled();
    centre = PARIS;
    panel.addAtCentre?.();
    expect(directions.addStop).toHaveBeenCalledExactlyOnceWith(PARIS);
  });

  it("adds the dropped pin under its name, and nothing without a pin", () => {
    const { panel, draw } = drawn();
    const directions = fakeDirections();
    draw(inputs({ directions }));
    panel.addPin?.();
    expect(directions.addStop).not.toHaveBeenCalled();
    draw(inputs({ directions, pin: PARIS }));
    panel.addPin?.();
    expect(directions.addStop).toHaveBeenCalledExactlyOnceWith(
      PARIS,
      EN_GB_CATALOGUE["tools.directions.droppedPin"],
    );
  });
});
