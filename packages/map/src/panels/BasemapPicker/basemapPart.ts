// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import type { BasemapInputs } from "./basemapBinding";

/** What a person chose in the picker, from outside the sheet's content. */
export interface BasemapPartProps
  extends Pick<BasemapInputs, "value" | "onChange"> {}

/** What the picker takes from the services: the basemaps on offer, which are marked unavailable and the chosen map shape. */
export type BasemapPartServices = Pick<
  BasemapInputs,
  | "catalogue"
  | "unavailable"
  | "clearUnavailable"
  | "projection"
  | "setProjection"
>;

/** What the basemap picker is drawn from. */
export function basemapPart(
  { value, onChange }: BasemapPartProps,
  services: BasemapPartServices,
): BasemapInputs {
  return { ...services, value, onChange };
}
