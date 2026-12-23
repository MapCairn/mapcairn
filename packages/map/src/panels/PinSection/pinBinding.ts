// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import type { ClipboardWriter, LatLng, SearchProvider } from "@mapcairn/core";
import { memoLast } from "../../lit/memoLast";
import type { PartBinding } from "../SheetContent/partBinding";
import type { PinSectionElement } from "./PinSectionElement";
import { type PinSectionContent, pinSectionContent } from "./pinSectionContent";

/** The pin on the map, as its card draws it. */
export interface PinDetails {
  /** Where the pin is. */
  readonly position: LatLng;
  /** Called when the person chooses "Clear pin". */
  readonly onClear: () => void;
  /**
   * What the address lookup sends and to whom, shown under the "Look up
   * address" button, which it describes. Defaults to the catalog's
   * `tools.pin.lookupNote`, which does not name the service because the SDK
   * does not know which one a host uses. A host names its search provider
   * here. Plain text.
   */
  readonly lookupNote?: string;
}

/** What the Pin section and the pin's card are drawn from. */
export interface PinInputs {
  /** The pin on the map. Without one the section offers no card. */
  readonly pin?: PinDetails;
  /** Drops a pin at the center of the map. */
  readonly dropPin: () => void;
  /** Shows the card of the pin on the map. */
  readonly showPin: () => void;
  /** The provider that looks an address up. */
  readonly search: SearchProvider;
  /** The clipboard the coordinates are written to. */
  readonly clipboard: ClipboardWriter;
  /** Whether the clipboard is a real one, so the card offers Copy. */
  readonly canCopy: boolean;
  /** Whether the search provider is a real one, so the card offers the lookup. */
  readonly canLookUp: boolean;
}

/** Hands the Pin section its words and what its buttons do. */
export function createPinBinding(): PartBinding<PinSectionElement, PinInputs> {
  const content = memoLast<PinSectionContent>();
  return {
    draw(section, inputs, { headingId, messages }) {
      section.headingId = headingId;
      section.content = content([messages], () => pinSectionContent(messages));
      section.hasPin = inputs.pin !== undefined;
      section.dropPin = inputs.dropPin;
      section.showPin = inputs.showPin;
    },
  };
}
