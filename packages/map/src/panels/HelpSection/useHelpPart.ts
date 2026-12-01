// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { usePreferences } from "../../services";
import type { HelpInputs } from "./helpBinding";

/** What Help is told from outside the sheet's content. Each has the default a full map wants. */
export interface HelpPartProps
  extends Pick<HelpInputs, "startTour" | "about">,
    Partial<Pick<HelpInputs, "hasSearch" | "shortcuts">> {}

/** What the Help section is drawn from. */
export function useHelpPart({
  startTour,
  about,
  hasSearch = true,
  shortcuts = {},
}: HelpPartProps): HelpInputs {
  const { finePointer } = usePreferences();
  return { finePointer, startTour, about, hasSearch, shortcuts };
}
