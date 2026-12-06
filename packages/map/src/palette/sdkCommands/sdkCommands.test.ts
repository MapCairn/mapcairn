// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import type { DrawShape } from "@mapcairn/core";
import { describe, expect, it, vi } from "vitest";
import type { MapTool } from "../../element/tools";
import { createSdkCommandSource, type SdkCommandInputs } from "./sdkCommands";

const SHAPE: DrawShape = {
  id: "1",
  kind: "line",
  label: "Line 1",
  done: true,
  vertices: [
    { lat: 1, lng: 2 },
    { lat: 3, lng: 4 },
  ],
};

function idsFor(tools: readonly MapTool[]): string[] {
  const inputs = {
    tools: new Set(tools),
    draw: {
      getSnapshot: () => ({ state: { shapes: [SHAPE] } }),
      select: vi.fn(),
    },
    showBox: vi.fn(),
    controller: { getState: () => ({}), openDraw: vi.fn() },
  } as unknown as SdkCommandInputs;
  return createSdkCommandSource(inputs)().map((command) => command.id);
}

describe("createSdkCommandSource and the drawn shapes", () => {
  it("lists no drawn shape without the Draw tool", () => {
    expect(
      idsFor([]).filter((id) => id.startsWith("mapcairn.drawing.")),
    ).toEqual([]);
  });

  it("lists each drawn shape with the Draw tool", () => {
    expect(idsFor(["draw"])).toContain("mapcairn.drawing.1");
  });
});
