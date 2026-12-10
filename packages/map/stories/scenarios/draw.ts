// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import type { DrawKind, FakeMapAdapter, LatLng } from "@mapcairn/core";
import type { MeasureMode } from "../../src";
import {
  buttonNamed,
  byTestId,
  pressButton,
  pressTestId,
  untilShown,
} from "../drive";
import type { Scenario, Steps } from "../scenario";

/** How far the map is moved between two points, in pixels, so the points are not the same place. */
const BETWEEN_POINTS_PX = 40;

/** Points of a line, and of an area, as drawn. */
const LINE_POINTS = 3;
const AREA_POINTS = 3;

/** A circle's centre and a point on its edge. */
const CIRCLE_POINTS = 2;

/** A line along a street, to show as a measurement. */
const MEASURED_LINE: readonly LatLng[] = [
  { lat: -33.9258, lng: 18.4232 },
  { lat: -33.9249, lng: 18.4241 },
  { lat: -33.9231, lng: 18.4262 },
];

/** An outline of a block, to show as a measurement. */
const MEASURED_AREA: readonly LatLng[] = [
  { lat: -33.925, lng: 18.423 },
  { lat: -33.925, lng: 18.426 },
  { lat: -33.927, lng: 18.426 },
  { lat: -33.927, lng: 18.423 },
];

/** Opens Draw and waits for its toolbar. */
async function openDraw({ element }: Steps): Promise<void> {
  await pressButton(element, "chrome.bar.draw");
  await untilShown(element, "draw-toolbar");
}

/** Chooses what to draw. */
async function chooseKind(element: HTMLElement, kind: DrawKind): Promise<void> {
  await pressTestId(element, `draw-mode-${kind}`);
}

/** Adds points at the map's centre, moving the map between them. */
async function addPoints(steps: Steps, count: number): Promise<void> {
  const adapter = steps.services.fakes.maps[0] as FakeMapAdapter;
  for (let added = 0; added < count; added += 1) {
    if (added > 0) {
      adapter.panBy(BETWEEN_POINTS_PX, BETWEEN_POINTS_PX);
    }
    await pressTestId(steps.element, "draw-add-point");
  }
}

/** Opens Draw, chooses a kind and adds points. */
export function drawing(
  kind: DrawKind,
  points: number,
): (steps: Steps) => Promise<void> {
  return async (steps) => {
    await openDraw(steps);
    await chooseKind(steps.element, kind);
    await addPoints(steps, points);
  };
}

/** Shows a measurement of the points, as a page does with `showMeasurement`. */
function measuring(mode: MeasureMode, points: readonly LatLng[]): Scenario {
  return {
    tools: "draw",
    play: async ({ element }) => {
      // The interface lends the action once the engine has mounted, which is
      // when its Draw button is in the page.
      await buttonNamed(element, "chrome.bar.draw");
      element.showMeasurement(mode, points);
      await byTestId(element, "draw-measure");
    },
  };
}

/** The states of drawing each kind of shape, in the order Draw offers them. */
export const DRAW_KINDS: Readonly<Record<DrawKind, Scenario>> = {
  point: { tools: "draw", play: drawing("point", 1) },
  line: { tools: "draw", play: drawing("line", LINE_POINTS) },
  polygon: { tools: "draw", play: drawing("polygon", AREA_POINTS) },
  circle: {
    tools: "draw",
    play: async (steps) => {
      await openDraw(steps);
      await chooseKind(steps.element, "circle");
      await addPoints(steps, CIRCLE_POINTS);
      await byTestId(steps.element, "draw-radius-larger");
    },
  },
};

/** The states of the draw tool. */
export const DRAW_SCENARIOS = {
  Ready: { tools: "draw", play: openDraw },
  Point: DRAW_KINDS.point,
  Line: DRAW_KINDS.line,
  Area: DRAW_KINDS.polygon,
  Circle: DRAW_KINDS.circle,
  FinishedLine: {
    tools: "draw",
    play: async (steps) => {
      await drawing("line", LINE_POINTS)(steps);
      await pressTestId(steps.element, "draw-done");
      await byTestId(steps.element, "draw-selected-group");
    },
  },
  FewestPointsReason: {
    tools: "draw",
    play: async (steps) => {
      await drawing("line", 2)(steps);
      await pressTestId(steps.element, "draw-done");
      await pressTestId(steps.element, "draw-vertex-next");
      await byTestId(steps.element, "draw-point-reason");
    },
  },
  MeasureDistance: measuring("distance", MEASURED_LINE),
  MeasureArea: measuring("area", MEASURED_AREA),
} as const satisfies Record<string, Scenario>;
