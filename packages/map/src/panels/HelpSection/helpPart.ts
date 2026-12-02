// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import type { HelpInputs } from "./helpBinding";

/** What Help is told from outside the sheet's content. Each has the default a full map wants. */
export interface HelpPartProps
  extends Pick<HelpInputs, "startTour" | "about">,
    Partial<Pick<HelpInputs, "hasSearch" | "shortcuts">> {}

/** What Help takes from the device: whether the primary input is a fine pointer. */
export type HelpPartServices = Pick<HelpInputs, "finePointer">;

/** What the Help section is drawn from. */
export function helpPart(
  { startTour, about, hasSearch = true, shortcuts = {} }: HelpPartProps,
  { finePointer }: HelpPartServices,
): HelpInputs {
  return { finePointer, startTour, about, hasSearch, shortcuts };
}
