// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { useBasemapAvailability, useBasemaps } from "../../services";
import type { BasemapInputs } from "./basemapBinding";

/** What a person chose in the picker, from outside the sheet's content. */
export interface BasemapPartProps
  extends Pick<BasemapInputs, "value" | "onChange"> {}

/**
 * What the basemap picker is drawn from: the basemaps on offer
 * (`useBasemaps`) and which are marked unavailable (`useBasemapAvailability`).
 */
export function useBasemapPart({
  value,
  onChange,
}: BasemapPartProps): BasemapInputs {
  const catalogue = useBasemaps();
  const { unavailable, clear } = useBasemapAvailability();
  return {
    catalogue,
    value,
    unavailable,
    onChange,
    clearUnavailable: () => clear(),
  };
}
