// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import type { LeafPart } from "../../lit/leafPart";
import { elementHost } from "./TourCard.css";
import type { TourCardContent } from "./tourCardContent";

/** What {@link tourCardPart} sets its element from. */
export interface TourCardPartProps {
  /** Every word and button of the card for the current state. Hand over the same object until a word changes. */
  readonly content: TourCardContent;
  /** Called by the button that takes the tour. */
  readonly take: () => void;
  /** Called by Next. */
  readonly next: () => void;
  /** Called by Skip, by the ending's Close and by Escape. */
  readonly dismiss: () => void;
}

/** The tour card as a part: the card element, set from {@link TourCardPartProps}. */
export const tourCardPart: LeafPart<"tour", TourCardPartProps> = {
  element: "tour",
  className: elementHost,
  configure(card, { content, take, next, dismiss }) {
    card.content = content;
    card.take = take;
    card.next = next;
    card.dismiss = dismiss;
  },
};
