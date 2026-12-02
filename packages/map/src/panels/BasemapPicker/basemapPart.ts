// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import type { BasemapInputs } from "./basemapBinding";

/** What a person chose in the picker, from outside the sheet's content. */
export interface BasemapPartProps
  extends Pick<BasemapInputs, "value" | "onChange"> {}

/** What the picker takes from the services: the basemaps on offer and which are marked unavailable. */
export type BasemapPartServices = Pick<
  BasemapInputs,
  "catalogue" | "unavailable" | "clearUnavailable"
>;

/** What the basemap picker is drawn from. */
export function basemapPart(
  { value, onChange }: BasemapPartProps,
  services: BasemapPartServices,
): BasemapInputs {
  return { ...services, value, onChange };
}
