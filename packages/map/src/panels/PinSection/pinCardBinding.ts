// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import type { LatLng, SearchProvider } from "@mapcairn/core";
import { memoLast } from "../../lit/memoLast";
import {
  createPinCardSession,
  type PinCardSession,
} from "../../tools/PinCard/pinCardSession";
import type { Announce } from "../../ui/LiveRegion/announcer";
import type { PartBinding, PartContext } from "../SheetContent/partBinding";
import type { PinCardElement } from "./PinCardElement";
import type { PinInputs } from "./pinBinding";
import {
  type PinCardContent,
  type PinCardView,
  pinCardContent,
  pinCardView,
} from "./pinSectionContent";

/** What the binding was last handed, which the session reads as it runs. */
interface Latest {
  readonly inputs: PinInputs;
  readonly announce: Announce;
}

/**
 * Hands the pin's card its words and what it shows. It keeps the lookup and
 * the copy in a plain session (`createPinCardSession`), which announces them.
 * What the card held goes when the pin moves, goes or comes back, and when the
 * search provider changes. The card is named by `headingId`.
 *
 * @param redraw Asks for another draw, when the session has changed.
 */
export function createPinCardBinding(
  redraw: () => void,
): PartBinding<PinCardElement, PinInputs> {
  let latest: Latest | undefined;
  let session: PinCardSession | undefined;
  let placed: { position: LatLng | null; search: SearchProvider } | undefined;
  const content = memoLast<PinCardContent>();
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
    element: PinCardElement,
    inputs: PinInputs,
    { headingId, messages, announce }: PartContext,
  ) => {
    latest = { inputs, announce };
    const card = sessionFor();
    const position = follow(card, inputs);
    const snapshot = card.getSnapshot();
    const { canCopy, canLookUp } = inputs;
    const lookupNote = inputs.pin?.lookupNote;
    element.labelledBy = headingId;
    element.content = content([messages, lookupNote], () =>
      pinCardContent(messages, lookupNote),
    );
    element.pin = view([snapshot, position, canCopy, canLookUp], () =>
      position === null
        ? undefined
        : pinCardView(snapshot, position, { canCopy, canLookUp }),
    );
    element.lookUp = card.lookUp;
    element.copy = () => void card.copy();
    element.clear = inputs.pin?.onClear;
    element.addressShown = card.addressShown;
  };

  return { draw, dispose: () => session?.dispose() };
}
