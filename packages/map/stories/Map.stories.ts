// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import type { Meta, StoryObj } from "@storybook/web-components-vite";
import { expect, waitFor, within } from "storybook/test";
import { createPaletteMap } from "../e2e/fixture/paletteMap";
import type { MapCairnMapElement } from "../src";
import { DRAW_WAIT_MS } from "./drive";
import {
  globalsWithArgs,
  MAP_ARG_TYPES,
  type MapArgs,
  mapFromArgs,
} from "./mapControls";
import { applyMapGlobals } from "./support";

/** The wait for the interface to draw: several maps drawing at once on a docs tab are slower than one. */
const WAIT = { timeout: DRAW_WAIT_MS };

const meta = {
  title: "Map element",
  parameters: { layout: "fullscreen" },
  argTypes: MAP_ARG_TYPES,
} satisfies Meta<MapArgs>;

export default meta;

type Story = StoryObj<MapArgs>;

/** The `<mapcairn-map>` a story drew, once its canvas is in the page. */
function drawnMap(canvasElement: HTMLElement): MapCairnMapElement {
  const element = canvasElement.querySelector("mapcairn-map");
  if (element === null) {
    throw new Error("The story drew no map.");
  }
  return element as MapCairnMapElement;
}

/** Waits until the element has drawn its map, which commands and buttons need. */
async function untilDrawn(element: MapCairnMapElement): Promise<void> {
  await waitFor(() => expect(element.map).toBeDefined(), WAIT);
}

/** The map's own controls only: zoom, the compass, the credits and the scale. */
export const Chrome: Story = {
  args: { tools: "" },
  render: (args, { globals }) => mapFromArgs(args, globals),
};

/** Settings open in the sheet, which is a bottom sheet on a phone and a side panel on wider screens. */
export const Sheet: Story = {
  args: { tools: "layers settings" },
  render: (args, { globals }) => mapFromArgs(args, globals),
  play: async ({ canvasElement }) => {
    const element = drawnMap(canvasElement);
    await untilDrawn(element);
    const settings = await within(element).findByRole(
      "button",
      { name: /^(settings|instellings)$/i },
      WAIT,
    );
    settings.click();
  },
};

/** Every tool the element offers, so each one's controls show together. */
export const Tools: Story = {
  args: { tools: "search layers directions draw locate settings commands" },
  render: (args, { globals }) => mapFromArgs(args, globals),
};

/** The command palette, open over a map with a few commands of the page's own. */
export const Palette: Story = {
  // The page's own commands fix the tools, so the panel offers no tools control.
  argTypes: { tools: { table: { disable: true } } },
  render: (args, { globals }) =>
    applyMapGlobals(createPaletteMap(), globalsWithArgs(args, globals)),
  play: async ({ canvasElement }) => {
    const element = drawnMap(canvasElement);
    await untilDrawn(element);
    // The map exists before its palette is ready, so ask until it opens.
    await waitFor(async () => {
      element.openCommandPalette();
      await expect(within(element).queryByRole("dialog")).not.toBeNull();
    }, WAIT);
  },
};
