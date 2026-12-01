// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import {
  announceImageFailed,
  announceImageSaved,
  type MapAdapter,
  type MapImageDrawing,
} from "@mapcairn/core";
import { memoLast } from "../../lit/memoLast";
import type { Announce } from "../../ui/LiveRegion/announcer";
import type { PartBinding } from "../SheetContent/partBinding";
import type { ExportSectionElement } from "./ExportSectionElement";
import { type ExportContent, exportContent } from "./exportContent";
import { filenameFor, imageOptions, saveBlob } from "./saveImage";

/** What the Save image section is drawn from. */
export interface ExportInputs {
  /** The map whose image is saved, or null where there is none, which disables the button. */
  readonly map: MapAdapter | null;
  /**
   * The credits drawn along the bottom of the saved image, such as the
   * basemap's and those of the layers that are on (see `creditsLine`).
   */
  readonly credits?: string;
  /** Shapes drawn over the map, put into the image because the engine does not hold them. */
  readonly drawing?: MapImageDrawing;
}

/**
 * Hands the Save image section its words and state, and saves the map as it
 * looks now, with its layers and credits, as a PNG file. The image is drawn in
 * the browser from what the map has already loaded, so nothing is requested or
 * sent anywhere. Every outcome is announced, and a failure is logged too. It
 * keeps whether a save is under way and whether the last one failed.
 *
 * @param redraw Asks for another draw, when that state has changed.
 */
export function createExportBinding(
  redraw: () => void,
): PartBinding<ExportSectionElement, ExportInputs> {
  let busy = false;
  let failed = false;
  const content = memoLast<ExportContent>();

  const save = async (
    map: MapAdapter,
    { credits, drawing }: ExportInputs,
    announce: Announce,
  ) => {
    busy = true;
    failed = false;
    redraw();
    try {
      const image = await map.toImage(imageOptions(credits, drawing));
      saveBlob(image, filenameFor(new Date()));
      announce(announceImageSaved(), { priority: "polite" });
    } catch (error) {
      console.error("The map image could not be saved.", error);
      failed = true;
      announce(announceImageFailed(), { priority: "assertive" });
    } finally {
      busy = false;
      redraw();
    }
  };

  return {
    draw(section, inputs, { headingId, messages, announce }) {
      const { map } = inputs;
      section.headingId = headingId;
      section.content = content([messages], () => exportContent(messages));
      section.busy = busy;
      section.disabled = !map;
      section.failed = failed;
      section.save = map ? () => void save(map, inputs, announce) : undefined;
    },
  };
}
