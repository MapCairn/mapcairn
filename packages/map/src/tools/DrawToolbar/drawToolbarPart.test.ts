// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { type DrawShape, FakeMessageCatalogue } from "@mapcairn/core";
import { describe, expect, it } from "vitest";
import type { DrawToolbarElement } from "./DrawToolbarElement";
import type { DrawToolbarPartProps } from "./drawToolbarPart";
import { drawToolbarPart } from "./drawToolbarPart";
import type { UseDraw } from "./useDraw";

const TRIANGLE = [
  { lat: 0, lng: 0 },
  { lat: 0, lng: 1 },
  { lat: 1, lng: 0 },
];

const polygon = {
  id: "s1",
  kind: "polygon",
  label: "Shape 1",
  vertices: TRIANGLE,
  done: true,
} as DrawShape;

/** Only what `configure` reads of the drawing state; the rest is not touched here. */
function drawing(state: Partial<UseDraw>): UseDraw {
  return {
    mode: "polygon",
    draft: null,
    selected: null,
    selection: null,
    ...state,
  } as UseDraw;
}

/** Runs `configure` on a plain object, so only what the part sets is seen. */
function configured(state: Partial<UseDraw>): DrawToolbarElement {
  const toolbar = {} as DrawToolbarElement;
  const props = {
    content: {},
    messages: new FakeMessageCatalogue(),
    direction: "ltr",
    draw: drawing(state),
    onDone: () => undefined,
    onOpenShapes: () => undefined,
  } as unknown as DrawToolbarPartProps;
  drawToolbarPart.configure(toolbar, props);
  return toolbar;
}

describe("drawToolbarPart.configure", () => {
  it("names the group of a selected polygon by the shape and its point count", () => {
    const toolbar = configured({ selected: polygon });

    expect(toolbar.groupKind).toBe("path");
    expect(toolbar.groupLabel).toBe("Shape 1, 3 points");
    expect(toolbar.selected).toBe(true);
    expect(toolbar.vertexSelected).toBe(false);
  });

  it("names the group by the selected point when one is selected", () => {
    const toolbar = configured({
      selected: polygon,
      selection: { vertex: 1 } as UseDraw["selection"],
    });

    expect(toolbar.groupLabel).toBe("Shape 1, point 2 of 3");
    expect(toolbar.vertexSelected).toBe(true);
  });

  it("has no group while a shape is being drawn", () => {
    const toolbar = configured({
      selected: polygon,
      draft: {} as UseDraw["draft"],
    });

    expect(toolbar.groupKind).toBe("none");
    expect(toolbar.groupLabel).toBe("");
    expect(toolbar.drawing).toBe(true);
  });
});
