// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import type { ClipboardPort, LatLng, SearchProvider } from "@mapcairn/core";
import { memoLast } from "../../lit/memoLast";
import {
  createPinCardSession,
  type PinCardSession,
} from "../../tools/PinCard/pinCardSession";
import type { Announce } from "../../ui/LiveRegion/announcer";
import type { PartBinding, PartContext } from "../SheetContent/partBinding";
import type { PinSectionElement } from "./PinSectionElement";
import {
  type PinCardView,
  type PinSectionContent,
  pinCardView,
  pinSectionContent,
} from "./pinSectionContent";

/** The pin on the map, as the Pin section draws its card. */
export interface PinDetails {
  /** Where the pin is. */
  readonly position: LatLng;
  /** Called when the person chooses "Clear pin". */
  readonly onClear: () => void;
  /**
   * What the address lookup sends and to whom, shown under the "Look up
   * address" button, which it describes. Defaults to the catalogue's
   * `tools.pin.lookupNote`, which does not name the service because the SDK
   * does not know which one a host uses. A host names its search provider
   * here. Plain text.
   */
  readonly lookupNote?: string;
}

/** What the Pin section is drawn from. */
export interface PinInputs {
  /** The pin on the map. Without one there is no card and no note. */
  readonly pin?: PinDetails;
  /** Drops a pin at the centre of the map. */
  readonly dropPin: () => void;
  /** The provider that looks an address up. */
  readonly search: SearchProvider;
  /** The clipboard the coordinates are written to. */
  readonly clipboard: ClipboardPort;
  /** Whether the clipboard is a real one, so the card offers Copy. */
  readonly canCopy: boolean;
  /** Whether the search provider is a real one, so the card offers the lookup. */
  readonly canLookUp: boolean;
}

/** What the binding was last handed, which the session reads as it runs. */
interface Latest {
  readonly inputs: PinInputs;
  readonly announce: Announce;
}

/**
 * Hands the Pin section its words and what its card shows. It keeps the lookup
 * and the copy in a plain session (`createPinCardSession`), which announces
 * them. The card is the same section whether or not there is a pin, so what it
 * held goes when the pin moves, goes or comes back, and when the search
 * provider changes.
 *
 * @param redraw Asks for another draw, when the session has changed.
 */
export function createPinBinding(
  redraw: () => void,
): PartBinding<PinSectionElement, PinInputs> {
  let latest: Latest | undefined;
  let session: PinCardSession | undefined;
  let placed: { position: LatLng | null; search: SearchProvider } | undefined;
  const content = memoLast<PinSectionContent>();
  const view = memoLast<PinCardView | undefined>();

  const sessionFor = (): PinCardSession => {
    if (session === undefined) {
      // Only `draw` makes the session, after it has set `latest`.
      const read = () => latest as Latest;
      session = createPinCardSession({
        position: () => read().inputs.pin?.position ?? null,
        search: () => read().inputs.search,
        clipboard: () => read().inputs.clipboard,
        announce: () => read().announce,
      });
      session.subscribe(redraw);
    }
    return session;
  };

  /** Puts the card back to not looked up when what its answers are for has changed. */
  const follow = (card: PinCardSession, inputs: PinInputs): LatLng | null => {
    const next = inputs.pin?.position ?? null;
    const moved =
      placed === undefined ||
      placed.position?.lat !== next?.lat ||
      placed.position?.lng !== next?.lng;
    if (!moved && placed?.search === inputs.search) {
      return placed.position;
    }
    placed = { position: next, search: inputs.search };
    card.reset();
    return next;
  };

  const draw = (
    section: PinSectionElement,
    inputs: PinInputs,
    { headingId, messages, announce }: PartContext,
  ) => {
    latest = { inputs, announce };
    const card = sessionFor();
    const position = follow(card, inputs);
    const snapshot = card.getSnapshot();
    const { canCopy, canLookUp } = inputs;
    const lookupNote = inputs.pin?.lookupNote;
    section.headingId = headingId;
    section.content = content([messages, lookupNote], () =>
      pinSectionContent(messages, lookupNote),
    );
    section.pin = view([snapshot, position, canCopy, canLookUp], () =>
      position === null
        ? undefined
        : pinCardView(snapshot, position, { canCopy, canLookUp }),
    );
    section.dropPin = inputs.dropPin;
    section.lookUp = card.lookUp;
    section.copy = () => void card.copy();
    section.clear = inputs.pin?.onClear;
    section.addressShown = card.addressShown;
  };

  return { draw, dispose: () => session?.dispose() };
}
