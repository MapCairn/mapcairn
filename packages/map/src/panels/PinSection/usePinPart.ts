// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { useClipboard, useSearchProvider } from "../../services/hooks";
import { useAnyStandIn } from "../../services/standIns";
import type { PinInputs } from "./pinBinding";

/** What the Pin section is told from outside the sheet's content. */
export interface PinPartProps extends Pick<PinInputs, "pin" | "dropPin"> {}

/**
 * What the Pin section is drawn from. Inside a mounted map whose clipboard or
 * search provider only stands in for one (the browser bundle's clipboard
 * always does), the card leaves out Copy or the lookup and its note.
 */
export function usePinPart({ pin, dropPin }: PinPartProps): PinInputs {
  const clipboard = useClipboard();
  const search = useSearchProvider();
  // A port that only stands in would answer and do nothing, so offer nothing
  // that reaches it.
  const canCopy = !useAnyStandIn("clipboard");
  const canLookUp = !useAnyStandIn("search");
  return { pin, dropPin, search, clipboard, canCopy, canLookUp };
}
