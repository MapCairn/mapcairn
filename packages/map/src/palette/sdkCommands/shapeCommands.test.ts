// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import type { DrawShape } from "@mapcairn/core";
import { describe, expect, it, vi } from "vitest";
import { shapeCommands } from "./shapeCommands";

const shape = (id: string, done = true): DrawShape => ({
  id,
  kind: "line",
  label: `Line ${id}`,
  done,
  vertices: [
    { lat: 1, lng: 2 },
    { lat: 3, lng: 4 },
  ],
});

function setup(initial: readonly DrawShape[]) {
  let shapes = initial;
  const select = vi.fn();
  const openDraw = vi.fn();
  const showBox = vi.fn();
  const commands = () =>
    shapeCommands({
      draw: { getSnapshot: () => ({ state: { shapes } }) as never, select },
      controller: { openDraw },
      showBox,
    });
  return {
    commands,
    select,
    openDraw,
    showBox,
    remove: () => {
      shapes = [];
    },
  };
}

describe("shapeCommands", () => {
  it("names each finished shape and leaves out the one being drawn", () => {
    const { commands } = setup([shape("1"), shape("2", false)]);

    expect(commands().map((command) => command.title)).toEqual(["Line 1"]);
  });

  it("selects the shape, opens Draw and shows the shape's box", () => {
    const { commands, select, openDraw, showBox } = setup([shape("1")]);

    void commands()[0]?.run();

    expect(select).toHaveBeenCalledWith("1");
    expect(openDraw).toHaveBeenCalledTimes(1);
    expect(showBox).toHaveBeenCalledWith({
      south: 1,
      west: 2,
      north: 3,
      east: 4,
    });
  });

  it("runs nothing for a shape that was removed after the palette read it", () => {
    const { commands, select, openDraw, showBox, remove } = setup([shape("1")]);
    const [command] = commands();

    remove();
    void command?.run();

    expect(select).not.toHaveBeenCalled();
    expect(openDraw).not.toHaveBeenCalled();
    expect(showBox).not.toHaveBeenCalled();
  });
});
