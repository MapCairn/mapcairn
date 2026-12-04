// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import {
  type DefinitionText,
  type MessageCatalogue,
  resolveText,
  type TourState,
  type TourStep,
} from "@mapcairn/core";
import type { FocusTargets } from "../../chrome/focusTargets";
import type { Announce } from "../../ui/LiveRegion";

/** Whether focus is inside the card now. */
function holdsFocus(card: Element | null): boolean {
  return card?.contains(card.ownerDocument.activeElement) ?? false;
}

/** What {@link TourCardBehaviour.beforePaint} reads. */
export interface TourCardBeforePaint {
  /** The card's slot is about to be hidden (inert). */
  readonly hidden: boolean;
  /** The drawn card, or null while there is none. */
  readonly card: Element | null;
  /** Puts focus on the control a name stands for, or on the map for null. */
  readonly restoreFocus: FocusTargets["restore"];
}

/** What {@link TourCardBehaviour.afterPaint} reads. */
export interface TourCardAfterPaint {
  readonly state: TourState;
  /** The current step while running, else null. */
  readonly step: TourStep | null;
  /** Grows each time the card's heading should take focus. */
  readonly focusRequest: number;
  /** The card's slot is hidden, so an inert card cannot take focus. */
  readonly hidden: boolean;
  /** The drawn card's heading, or null while there is none. */
  readonly heading: HTMLElement | null;
  readonly messages: MessageCatalogue;
  readonly announce: Announce;
  /** Read out once when the welcome card appears. */
  readonly welcomeAnnouncement: DefinitionText;
  /** The person asked for less motion, so the ring's scroll jumps. */
  readonly reducedMotion: boolean;
  /** The control a step names, or null when it is not on the page. */
  readonly elementFor: FocusTargets["element"];
}

/**
 * What a tour card does besides drawing, for one card: the rules that need the
 * page, with no framework. The owner calls {@link beforePaint} as the card is
 * set and before the browser paints (a layout effect), {@link afterPaint}
 * after each set, and {@link release} when the card goes. Each call can be
 * repeated with the same inputs: what is done is done once.
 */
export interface TourCardBehaviour {
  /**
   * Gives focus up when the card's slot is about to be hidden with focus
   * inside it, while focus is still there: the browser applies `inert` after.
   */
  beforePaint(inputs: TourCardBeforePaint): void;
  /**
   * Speaks the welcome announcement once, moves focus to the heading for a new
   * request (not while the slot is hidden, which waits until it shows), and
   * rings the control the current step names, scrolling it into view.
   */
  afterPaint(inputs: TourCardAfterPaint): void;
  /** Takes the ring off the control it is on. */
  release(): void;
}

/**
 * What the last look for a step's control was made from, and the control it
 * found: null when the control was not on the page, which is remembered too,
 * so a control that appears later does not get a ring until an input changes.
 */
interface Ring {
  readonly target: string;
  readonly elementFor: FocusTargets["element"];
  readonly reducedMotion: boolean;
  readonly element: HTMLElement | null;
}

/** Makes the behaviour of one tour card, which the owner keeps for as long as the card lasts. */
export function createTourCardBehaviour(): TourCardBehaviour {
  let announced = false;
  let handledFocus = 0;
  let ring: Ring | null = null;

  const announceWelcome = (inputs: TourCardAfterPaint): void => {
    if (inputs.state.status !== "welcome" || announced) {
      return;
    }
    announced = true;
    inputs.announce(resolveText(inputs.messages, inputs.welcomeAnnouncement));
  };

  const focusHeading = ({
    focusRequest,
    hidden,
    heading,
  }: TourCardAfterPaint): void => {
    if (focusRequest <= handledFocus || hidden || !heading) {
      return;
    }
    heading.focus();
    if (heading.ownerDocument.activeElement === heading) {
      handledFocus = focusRequest;
    }
  };

  const ringIsFor = (
    target: string,
    { elementFor, reducedMotion }: TourCardAfterPaint,
  ): boolean =>
    ring?.target === target &&
    ring.elementFor === elementFor &&
    ring.reducedMotion === reducedMotion;

  const removeRing = (): void => {
    ring?.element?.removeAttribute("data-tour-highlight");
    ring = null;
  };

  const moveRing = (inputs: TourCardAfterPaint): void => {
    const target = inputs.step?.target;
    if (target && ringIsFor(target, inputs)) {
      return;
    }
    removeRing();
    if (!target) {
      return;
    }
    const element = inputs.elementFor(target);
    ring = {
      target,
      elementFor: inputs.elementFor,
      reducedMotion: inputs.reducedMotion,
      element,
    };
    element?.setAttribute("data-tour-highlight", "true");
    element?.scrollIntoView({
      block: "nearest",
      behavior: inputs.reducedMotion ? "auto" : "smooth",
    });
  };

  return {
    beforePaint({ hidden, card, restoreFocus }) {
      if (hidden && holdsFocus(card)) {
        restoreFocus(null);
      }
    },
    afterPaint(inputs) {
      announceWelcome(inputs);
      focusHeading(inputs);
      moveRing(inputs);
    },
    release: removeRing,
  };
}

/**
 * Runs `action`, which closes or skips the card, and gives focus up to the map
 * when the card held it, since the card is about to go.
 */
export function leaveTourCard(
  card: Element | null,
  restoreFocus: FocusTargets["restore"],
  action: () => void,
): void {
  const hadFocus = holdsFocus(card);
  action();
  if (hadFocus) {
    restoreFocus(null);
  }
}
