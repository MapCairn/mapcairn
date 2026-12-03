// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import {
  FakeMessageCatalogue,
  type LatLng,
  type UnitSystem,
} from "@mapcairn/core";
import { screen } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { definePrivateElements } from "../../lit/elements";
import { type MountedLeaf, mountLeaf } from "../../lit/mountLeaf";
import type { PrivateElementTags } from "../../lit/privateElements";
import { elementHost } from "./MeasureToolbar.css";
import {
  createMeasureSession,
  type MeasureSession,
  measureReadout,
} from "./measureSession";
import { measureToolbarContent } from "./measureToolbarContent";
import { measureToolbarPart } from "./measureToolbarPart";
import type { MeasureToolbarProps } from "./measureToolbarProps";

let tags: PrivateElementTags;

beforeAll(() => {
  tags = definePrivateElements();
});

const MESSAGES = new FakeMessageCatalogue();
const ORIGIN: LatLng = { lat: 0, lng: 0 };
const ONE_DEGREE_EAST: LatLng = { lat: 0, lng: 1 };

let toolbar: MountedLeaf<"measure", MeasureToolbarProps> | undefined;
let session: MeasureSession | undefined;

type Handlers = Partial<
  Pick<MeasureToolbarProps, "onAddPointAtCentre" | "onDone">
>;

/** The toolbar over a real measurement, drawn again as the measurement changes, as the chrome does. */
async function draw(units: UnitSystem = "metric", handlers: Handlers = {}) {
  const measure = createMeasureSession({
    announce: () => () => undefined,
    units,
  });
  session = measure;
  let latest: Handlers = handlers;
  const propsOf = (): MeasureToolbarProps => {
    const snapshot = measure.getSnapshot();
    return {
      content: measureToolbarContent(MESSAGES, "Measurement"),
      direction: "ltr",
      measure: {
        ...snapshot,
        readout: measureReadout(snapshot, units, MESSAGES),
        addPoint: measure.addPoint,
        movePoint: measure.movePoint,
        undo: measure.undo,
        clear: measure.clear,
        setMode: measure.setMode,
      },
      onAddPointAtCentre: () => undefined,
      onDone: () => undefined,
      ...latest,
    };
  };
  const mounted = mountLeaf(tags, measureToolbarPart, propsOf());
  toolbar = mounted;
  document.body.append(mounted.element);
  measure.subscribe(() => mounted.update(propsOf()));
  // The switch inside the toolbar draws a microtask later.
  await screen.findByRole("radiogroup", { name: "Measure" });
  return {
    element: mounted.element,
    measure,
    update: (next: Handlers) => {
      latest = next;
      mounted.update(propsOf());
    },
  };
}

afterEach(() => {
  toolbar?.destroy();
  session?.dispose();
  toolbar = undefined;
  session = undefined;
});

const button = (name: string) => screen.getByRole("button", { name });
const readout = () => screen.getByTestId("measure-readout").textContent;

describe("the measure toolbar as a part", () => {
  it("is drawn in a host that makes no box, as a landmark with the name it was given", async () => {
    const { element } = await draw();

    expect(element.className).toBe(elementHost);
    expect(
      screen.getByRole("region", { name: "Measurement" }),
    ).toBeInTheDocument();
    expect(readout()).toBe("0 m");
  });

  it("shows the running total as points are added, in the units it is given", async () => {
    const { measure } = await draw("imperial");

    measure.addPoint(ORIGIN);
    measure.addPoint(ONE_DEGREE_EAST);

    expect(readout()).toBe("69.1 mi");
  });

  it("disables undo and clear until there is a point, and enables them with one", async () => {
    const { measure } = await draw();
    expect(button("Undo last point")).toHaveAttribute("aria-disabled", "true");
    expect(button("Clear points")).toHaveAttribute("aria-disabled", "true");

    measure.addPoint(ORIGIN);

    expect(button("Undo last point")).not.toHaveAttribute("aria-disabled");
    expect(button("Clear points")).not.toHaveAttribute("aria-disabled");
  });

  it("undoes and clears through the measurement", async () => {
    const { measure } = await draw();
    measure.addPoint(ORIGIN);
    measure.addPoint(ONE_DEGREE_EAST);

    button("Undo last point").click();
    expect(measure.getSnapshot().points).toEqual([ORIGIN]);

    button("Clear points").click();
    expect(measure.getSnapshot().points).toEqual([]);
  });

  it("switches the measurement to area and back from the segmented control", async () => {
    const { measure } = await draw();

    screen.getByRole("radio", { name: "Area" }).click();
    expect(measure.getSnapshot().mode).toBe("area");
    await vi.waitFor(() => expect(readout()).toBe("0 m²"));
    await vi.waitFor(() =>
      expect(screen.getByRole("radio", { name: "Area" })).toHaveAttribute(
        "aria-checked",
        "true",
      ),
    );

    screen.getByRole("radio", { name: "Distance" }).click();
    expect(measure.getSnapshot().mode).toBe("distance");
  });

  it("calls onAddPointAtCentre from its button and onDone from Done, each only for its own", async () => {
    const onAddPointAtCentre = vi.fn();
    const onDone = vi.fn();
    await draw("metric", { onAddPointAtCentre, onDone });

    button("Add point at map centre").click();
    expect(onAddPointAtCentre).toHaveBeenCalledTimes(1);
    expect(onDone).not.toHaveBeenCalled();

    button("Done").click();
    expect(onDone).toHaveBeenCalledTimes(1);
    expect(onAddPointAtCentre).toHaveBeenCalledTimes(1);
  });

  it("uses the callbacks of the latest update", async () => {
    const first = vi.fn();
    const second = vi.fn();
    const { update } = await draw("metric", { onDone: first });

    update({ onDone: second });
    button("Done").click();

    expect(first).not.toHaveBeenCalled();
    expect(second).toHaveBeenCalledTimes(1);
  });
});
