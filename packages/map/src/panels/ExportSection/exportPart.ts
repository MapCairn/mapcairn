// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import type { ExportInputs } from "./exportBinding";

/** What goes into the saved image, from outside the sheet's content. */
export interface ExportPartProps
  extends Pick<ExportInputs, "credits" | "drawing"> {}

/** What the Save image section takes from the page: the map it saves, or null outside one (a test, a guide). */
export type ExportPartServices = Pick<ExportInputs, "map">;

/** What the Save image section is drawn from. */
export function exportPart(
  { credits, drawing }: ExportPartProps,
  { map }: ExportPartServices,
): ExportInputs {
  return { map, credits, drawing };
}
