// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import {
  type DrawShape,
  FakeMessageCatalogue,
  type LatLng,
} from "@mapcairn/core";
import { describe, expect, it } from "vitest";
import {
  drawToolbarContent,
  selectedGroupLabel,
  selectedGroupOf,
} from "./drawToolbarContent";

const at = (lng: number, lat: number): LatLng => ({ lat, lng });

function shape(
  kind: DrawShape["kind"],
  vertices: readonly LatLng[],
  done = true,
): DrawShape {
  return {
    id: "s1",
    kind,
    label: "Shape 1",
    vertices,
    done,
  } as DrawShape;
}

const TRIANGLE = [at(0, 0), at(1, 0), at(0, 1)];

describe("drawToolbarContent", () => {
  it("says every word of the toolbar, with the landmark's name as it was given", () => {
    const content = drawToolbarContent(
      new FakeMessageCatalogue(),
      "Drawing of Hiking",
    );

    expect(content).toEqual({
      landmarkName: "Drawing of Hiking",
      label: "Draw",
      shapeToDraw: "Shape to draw",
      modes: [
        { value: "line", label: "Line" },
        { value: "polygon", label: "Area" },
        { value: "circle", label: "Circle" },
        { value: "point", label: "Point" },
      ],
      addPoint: "Add point at map centre",
      movePoint: "Move point to map centre",
      addPointLabel: "Add point",
      movePointLabel: "Move point",
      shapesLabel: "Shapes",
      undo: "Undo",
      nothingToUndo: "Nothing to undo",
      redo: "Redo",
      nothingToRedo: "Nothing to redo",
      cancelShape: "Cancel shape",
      deleteShape: "Delete shape",
      selectShapeFirst: "Select a shape first",
      shapesAndExport: "Shapes and export",
      finish: "Finish",
      done: "Done",
      previousPoint: "Previous point",
      nextPoint: "Next point",
      insertPoint: "Add after this point, at the map centre",
      insertPointLabel: "Add after",
      selectPointFirst: "Select a point first",
      atFewestPoints: "A line keeps two points, an area three",
      removePoint: "Remove point",
      removePointLabel: "Remove",
      smallerRadius: "Smaller radius",
      smallerRadiusLabel: "Smaller",
      largerRadius: "Larger radius",
      largerRadiusLabel: "Larger",
      radiusToCentre: "Set radius to map centre",
      radiusToCentreLabel: "Centre",
      hints: {
        point: "Tap the map to place a point, or use Add point.",
        line: "Tap the map to add points, or use Add point.",
        polygon: "Tap the map to add corners, or use Add point.",
        circle: "Tap the centre, then a point on the edge, or use Add point.",
      },
      selectedHint: "Drag a point, or use the arrow keys. Esc steps back.",
    });
  });

  it("looks each word up by its own key, in the catalogue's language", () => {
    const messages = new FakeMessageCatalogue({
      language: "af",
      overrides: {
        "tools.draw.toolbar": "Teken",
        "tools.draw.shapeToDraw": "Vorm",
        "tools.draw.mode.point": "Punt",
        "tools.draw.mode.line": "Lyn",
        "tools.draw.mode.polygon": "Veelhoek",
        "tools.draw.mode.circle": "Sirkel",
        "tools.addPointAtCentre": "Voeg punt by",
        "tools.draw.movePoint": "Skuif punt",
        "tools.draw.undo": "Ontdoen",
        "tools.draw.redo": "Herdoen",
        "tools.draw.cancelShape": "Kanselleer",
        "tools.draw.deleteShape": "Vee vorm uit",
        "tools.draw.shapesAndExport": "Vorms",
        "tools.draw.finish": "Voltooi",
        "tools.done": "Klaar",
        "tools.draw.previousPoint": "Vorige",
        "tools.draw.nextPoint": "Volgende",
        "tools.draw.insertPoint": "Voeg in",
        "tools.draw.removePoint": "Verwyder",
        "tools.draw.smallerRadius": "Kleiner",
        "tools.draw.largerRadius": "Groter",
        "tools.draw.radiusToCentre": "Radius",
        "tools.draw.selectedHint": "Gekies",
      },
    });

    const content = drawToolbarContent(messages, "Teken");

    expect(content.label).toBe("Teken");
    expect(content.shapeToDraw).toBe("Vorm");
    expect(content.modes.map((mode) => mode.label)).toEqual([
      "Lyn",
      "Veelhoek",
      "Sirkel",
      "Punt",
    ]);
    expect(content.addPoint).toBe("Voeg punt by");
    expect(content.movePoint).toBe("Skuif punt");
    expect(content.undo).toBe("Ontdoen");
    expect(content.redo).toBe("Herdoen");
    expect(content.cancelShape).toBe("Kanselleer");
    expect(content.deleteShape).toBe("Vee vorm uit");
    expect(content.shapesAndExport).toBe("Vorms");
    expect(content.finish).toBe("Voltooi");
    expect(content.done).toBe("Klaar");
    expect(content.previousPoint).toBe("Vorige");
    expect(content.nextPoint).toBe("Volgende");
    expect(content.insertPoint).toBe("Voeg in");
    expect(content.removePoint).toBe("Verwyder");
    expect(content.smallerRadius).toBe("Kleiner");
    expect(content.largerRadius).toBe("Groter");
    expect(content.radiusToCentre).toBe("Radius");
    expect(content.selectedHint).toBe("Gekies");
  });

  it("asks for the hint of every kind by its key, so a mode change needs no catalogue", () => {
    const messages = new FakeMessageCatalogue();

    drawToolbarContent(messages, "Drawing");

    const keys = messages.calls.map((call) => call.key);
    for (const kind of ["point", "line", "polygon", "circle"]) {
      expect(keys).toContain(`draw.hint.${kind}`);
    }
  });
});

describe("selectedGroupLabel", () => {
  const messages = new FakeMessageCatalogue();

  it("names a line or polygon by how many points it has, not by its label", () => {
    expect(selectedGroupLabel(messages, shape("polygon", TRIANGLE), null)).toBe(
      "3 points",
    );
  });

  it("uses the singular for one point", () => {
    expect(selectedGroupLabel(messages, shape("line", [at(0, 0)]), null)).toBe(
      "1 point",
    );
  });

  it("names the selected point, counting from one", () => {
    expect(selectedGroupLabel(messages, shape("polygon", TRIANGLE), 1)).toBe(
      "Point 2 of 3",
    );
  });

  it("names a circle by what its buttons change, not by its label, which the status line says", () => {
    expect(
      selectedGroupLabel(
        messages,
        { ...shape("circle", [at(0, 0)]), radiusMetres: 5 } as DrawShape,
        0,
      ),
    ).toBe("Radius");
  });
});

describe("selectedGroupOf", () => {
  const messages = new FakeMessageCatalogue();

  it("has no group while nothing is selected", () => {
    expect(selectedGroupOf(messages, null, false, null)).toEqual({
      kind: "none",
      label: "",
      caption: "",
    });
  });

  it("has no group while a shape is being drawn", () => {
    expect(
      selectedGroupOf(messages, shape("polygon", TRIANGLE), true, null),
    ).toEqual({ kind: "none", label: "", caption: "" });
  });

  it("has no group for a point", () => {
    expect(
      selectedGroupOf(messages, shape("point", [at(0, 0)]), false, 0),
    ).toEqual({ kind: "none", label: "", caption: "" });
  });

  it("is a path group for a line and a polygon, named by its point count, with a caption only once a point is selected", () => {
    expect(
      selectedGroupOf(messages, shape("line", TRIANGLE), false, null),
    ).toEqual({ kind: "path", label: "3 points", caption: "" });
    expect(
      selectedGroupOf(messages, shape("polygon", TRIANGLE), false, 2),
    ).toEqual({
      kind: "path",
      label: "Point 3 of 3",
      caption: "Point 3 of 3",
    });
  });

  it("is a circle group for a circle", () => {
    expect(
      selectedGroupOf(
        messages,
        { ...shape("circle", [at(0, 0)]), radiusMetres: 5 } as DrawShape,
        false,
        0,
      ),
    ).toEqual({ kind: "circle", label: "Radius", caption: "" });
  });
});
