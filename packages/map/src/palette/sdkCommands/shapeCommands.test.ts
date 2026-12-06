// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import {
  type DrawShape,
  FakeMessageCatalogue,
  resolveText,
} from "@mapcairn/core";
import { describe, expect, it, vi } from "vitest";
import { shapeCommands } from "./shapeCommands";

const CATALOGUE = new FakeMessageCatalogue({ language: "en-GB" });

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

    expect(
      commands().map((command) => resolveText(CATALOGUE, command.title)),
    ).toEqual(["Line 1"]);
  });

  it("reads the label as written, even when it equals a message key or holds markup", () => {
    const { commands } = setup([
      { ...shape("1"), label: "tools.draw.shapesLabel" },
      { ...shape("2"), label: "<b>x</b>" },
    ]);

    expect(
      commands().map((command) => resolveText(CATALOGUE, command.title)),
    ).toEqual(["tools.draw.shapesLabel", "<b>x</b>"]);
  });

  it("runs the shape that was chosen, not the first", () => {
    const second: DrawShape = {
      ...shape("2"),
      vertices: [
        { lat: 10, lng: 20 },
        { lat: 11, lng: 22 },
      ],
    };
    const { commands, select, showBox } = setup([shape("1"), second]);

    void commands()[1]?.run();

    expect(select).toHaveBeenCalledWith("2");
    expect(showBox).toHaveBeenCalledWith({
      south: 10,
      west: 20,
      north: 11,
      east: 22,
    });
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
