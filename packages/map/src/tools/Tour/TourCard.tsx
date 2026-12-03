// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import {
  type DefinitionText,
  type MessageCatalogue,
  resolveText,
  type TourState,
  type TourStep,
} from "@mapcairn/core";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { FocusTargets } from "../../chrome/focusTargets";
import type { MapController, TourView } from "../../controller/types";
import { PrivatePart } from "../../lit/PrivatePart";
import { useLoadedPrivateElements } from "../../lit/usePrivateElements";
import type { Announce } from "../../ui/LiveRegion";
import { elementHost } from "./TourCard.css";
import type { TourCardElement } from "./TourCardElement";
import { type TourCardCopy, tourCardContent } from "./tourCardContent";

export type { TourCardCopy } from "./tourCardContent";

/**
 * Where the tour is and what the card can do about it: the controller's view of
 * the tour and the controller's actions for the four buttons.
 */
export interface TourCardTour {
  /** Where the tour is: `off`, `welcome`, `running` or `ended`. */
  readonly state: TourState;
  /** The current step while running, else null. */
  readonly step: TourStep | null;
  /** Grows each time the card's heading should take focus. */
  readonly focusRequest: number;
  /** Starts at the first step, from the welcome card. */
  readonly start: () => void;
  /** Goes to the next step, or to the ending after the last. */
  readonly next: () => void;
  /** Ends the tour from the welcome card or any step. */
  readonly skip: () => void;
  /** Closes the ending card. */
  readonly close: () => void;
}

/**
 * The card's view of the tour, from what the controller holds: the tour's
 * view and its four actions, the welcome card's Start being `takeTour`, which
 * leaves whatever is open as it is.
 */
export function tourCardTour(
  view: TourView,
  controller: Pick<
    MapController,
    "takeTour" | "nextTourStep" | "skipTour" | "closeTour"
  >,
): TourCardTour {
  return {
    state: view.state,
    step: view.step,
    focusRequest: view.focusRequest,
    start: controller.takeTour,
    next: controller.nextTourStep,
    skip: controller.skipTour,
    close: controller.closeTour,
  };
}

/** Props for {@link TourCard}. */
export interface TourCardProps {
  /** The catalogue the card's words and the welcome announcement come from. */
  readonly messages: MessageCatalogue;
  /** Speaks the welcome announcement through the app-wide announcer. */
  readonly announce: Announce;
  /**
   * The person asked for less motion, so the ring's scroll jumps rather than
   * glides.
   */
  readonly reducedMotion: boolean;
  /**
   * The chrome's focus targets: the card rings the control a step names, and
   * gives focus up to the map when it closes or hides with focus inside it.
   */
  readonly focus: FocusTargets;
  /** The tour state and actions, from the controller. */
  readonly tour: TourCardTour;
  /** The welcome card, offered on a first visit. */
  readonly welcome: TourCardCopy & {
    /** Read out once when the welcome card appears, which takes no focus. */
    readonly announcement: DefinitionText;
  };
  /** The ending, after the last step. */
  readonly ending: TourCardCopy;
  /**
   * The card's slot is hidden (inert) because the sheet is modal or the bottom
   * row has come up to it. The card takes no focus meanwhile, and gives focus
   * up if it holds it.
   */
  readonly hidden: boolean;
}

/** Whether focus is inside the card now. */
function holdsFocus(card: Element | null): boolean {
  return card?.contains(card.ownerDocument.activeElement) ?? false;
}

/**
 * The first-visit tour's card: the welcome card, a step, or the ending. It is
 * a region named by its heading, not a dialog, because nothing is modal.
 *
 * @remarks The card is drawn by a private element (`TourCardElement`); this
 *   part takes the catalogue, the announcer and the motion preference as
 *   properties, builds the words, keeps what needs the page (the announcement,
 *   the focus rules and the ring on a step's control) and hands the element
 *   what it shows and a callback for each thing a person can do.
 *   The welcome card never takes focus. Taking the tour, Next and a
 *   restart from Help move focus to the heading; a step finished by doing it
 *   leaves focus with the person. Escape inside the card skips (or closes the
 *   ending) and prevents the default, so the app's own Escape does not also
 *   close a surface. When the card closes, or its slot hides because the sheet
 *   is modal or the bottom row has come up to it, with focus inside it, focus
 *   goes to the map. A request for focus made while the slot is hidden (a
 *   restart from Help that closes a sheet in the same update) waits until the
 *   slot shows, because an inert element cannot take it. While a step is current, its control carries
 *   `data-tour-highlight` and is scrolled into view.
 */
export function TourCard({
  messages,
  announce,
  reducedMotion,
  focus: { restore: restoreFocus, element: elementFor },
  tour,
  welcome,
  ending,
  hidden,
}: TourCardProps) {
  const cardRef = useRef<TourCardElement>(null);
  const handledFocus = useRef(0);
  const [announced, setAnnounced] = useState(false);
  const elements = useLoadedPrivateElements();
  const { state, step, focusRequest } = tour;
  // A new object would draw the card again on every commit, so the words are
  // rebuilt only when what they depend on changes.
  const content = useMemo(
    () => tourCardContent(messages, { state, step, welcome, ending }),
    [messages, state, step, welcome, ending],
  );

  useEffect(() => {
    if (state.status === "welcome" && !announced) {
      setAnnounced(true);
      announce(resolveText(messages, welcome.announcement));
    }
  }, [state.status, announced, announce, welcome.announcement, messages]);

  useEffect(() => {
    const heading = cardRef.current?.heading;
    if (focusRequest <= handledFocus.current || hidden || !heading) {
      return;
    }
    heading.focus();
    if (heading.ownerDocument.activeElement === heading) {
      handledFocus.current = focusRequest;
    }
  });

  // Runs before the browser applies `inert`, while focus is still in the card.
  useLayoutEffect(() => {
    if (hidden && holdsFocus(cardRef.current)) {
      restoreFocus(null);
    }
  }, [hidden, restoreFocus]);

  const target = step?.target;
  useEffect(() => {
    const element = target ? elementFor(target) : null;
    if (!element) {
      return;
    }
    element.setAttribute("data-tour-highlight", "true");
    element.scrollIntoView({
      block: "nearest",
      behavior: reducedMotion ? "auto" : "smooth",
    });
    return () => {
      element.removeAttribute("data-tour-highlight");
    };
  }, [target, elementFor, reducedMotion]);

  if (content === null || elements.status !== "ready") {
    return null;
  }

  const leave = (action: () => void) => {
    const hadFocus = holdsFocus(cardRef.current);
    action();
    if (hadFocus) {
      restoreFocus(null);
    }
  };
  const dismiss = () =>
    leave(state.status === "ended" ? tour.close : tour.skip);

  return (
    <PrivatePart<TourCardElement>
      tag={elements.value.tour}
      className={elementHost}
      elementRef={cardRef}
      configure={(card) => {
        card.content = content;
        card.take = tour.start;
        card.next = tour.next;
        card.dismiss = dismiss;
      }}
    />
  );
}
