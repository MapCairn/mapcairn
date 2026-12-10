// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import type { Meta, StoryObj } from "@storybook/web-components-vite";
import { expect, waitFor, within } from "storybook/test";
import { createPaletteMap } from "../e2e/fixture/paletteMap";
import type { MapCairnMapElement } from "../src";
import { applyMapGlobals, mapElement } from "./support";

const meta = {
  title: "Map element",
  parameters: { layout: "fullscreen" },
} satisfies Meta;

export default meta;

type Story = StoryObj<typeof meta>;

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
  await waitFor(() => expect(element.map).toBeDefined());
}

/** The map's own controls only: zoom, the compass, the credits and the scale. */
export const Chrome: Story = {
  render: (_args, { globals }) => mapElement({ tools: "", globals }),
};

/** Settings open in the sheet, which is a bottom sheet on a phone and a side panel on wider screens. */
export const Sheet: Story = {
  render: (_args, { globals }) =>
    mapElement({ tools: "layers settings", globals }),
  play: async ({ canvasElement }) => {
    const element = drawnMap(canvasElement);
    await untilDrawn(element);
    const settings = await within(element).findByRole("button", {
      name: /^(settings|instellings)$/i,
    });
    settings.click();
  },
};

/** Every tool the element offers, so each one's controls show together. */
export const Tools: Story = {
  render: (_args, { globals }) =>
    mapElement({
      tools: "search layers directions draw locate settings commands",
      globals,
    }),
};

/** The command palette, open over a map with a few commands of the page's own. */
export const Palette: Story = {
  render: (_args, { globals }) => applyMapGlobals(createPaletteMap(), globals),
  play: async ({ canvasElement }) => {
    const element = drawnMap(canvasElement);
    await untilDrawn(element);
    // The map exists before its palette is ready, so ask until it opens.
    await waitFor(async () => {
      element.openPalette();
      await expect(within(element).queryByRole("dialog")).not.toBeNull();
    });
  },
};
