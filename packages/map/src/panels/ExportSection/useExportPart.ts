// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { useContext } from "react";
import { MapContext } from "../../host";
import type { ExportInputs } from "./exportBinding";

/** What goes into the saved image, from outside the sheet's content. */
export interface ExportPartProps
  extends Pick<ExportInputs, "credits" | "drawing"> {}

/** What the Save image section is drawn from. */
export function useExportPart({
  credits,
  drawing,
}: ExportPartProps): ExportInputs {
  // Read optionally, so the section also renders outside a map (a test, a guide).
  const map = useContext(MapContext)?.adapter ?? null;
  return { map, credits, drawing };
}
