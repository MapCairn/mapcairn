// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import type { FileSaver, Services } from "@mapcairn/core";

/**
 * What the sheet's Layers and Shapes sections reach the page with, which the
 * mount settles once from the services it was given: they do not change while
 * the map is drawn.
 */
export interface SheetServices {
  /** Writes a layer's saved features to a file. */
  readonly saver: FileSaver;
  /** Whether there is a file opener, so shapes can be imported. */
  readonly canImport: boolean;
  /** Whether there is a real clipboard and address to make a link with. */
  readonly canCopyLink: boolean;
}

/**
 * The sheet's services from the map's services and the ports that only stand
 * in for one, which the interface offers nothing that would reach.
 */
export function sheetServicesOf(
  { fileSaver, fileOpener }: Pick<Services, "fileSaver" | "fileOpener">,
  standIns: ReadonlySet<keyof Services>,
): SheetServices {
  return {
    saver: fileSaver,
    canImport: fileOpener !== undefined,
    canCopyLink: !standIns.has("clipboard") && !standIns.has("url"),
  };
}
