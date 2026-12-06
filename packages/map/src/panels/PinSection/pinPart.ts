// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import type { PinInputs } from "./pinBinding";

/** What the Pin section is told from outside the sheet's content. */
export interface PinPartProps
  extends Pick<PinInputs, "pin" | "dropPin" | "showPin"> {}

/**
 * What the Pin section takes from the services: the search provider, the
 * clipboard, and whether each does anything. A port that only stands in (the
 * browser bundle's clipboard always does) would answer and do nothing, so the
 * card leaves out Copy or the lookup and its note.
 */
export type PinPartServices = Pick<
  PinInputs,
  "search" | "clipboard" | "canCopy" | "canLookUp"
>;

/** What the Pin section is drawn from. */
export function pinPart(
  { pin, dropPin, showPin }: PinPartProps,
  services: PinPartServices,
): PinInputs {
  return { pin, dropPin, showPin, ...services };
}
