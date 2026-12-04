// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import {
  type DefinitionText,
  type MessageCatalogue,
  resolveText,
  type TourState,
  type TourStep,
} from "@mapcairn/core";
import { memoLast } from "../../lit/memoLast";

/** The words of a card that is not a step. */
export interface TourCardCopy {
  /** The card's heading. */
  readonly heading: DefinitionText;
  /** The card's body text. */
  readonly text: DefinitionText;
}

/** What a button of the card does when it is pressed. */
export type TourCardAction = "take" | "next" | "dismiss";

/** One button of the card. */
export interface TourCardButton {
  /** What it asks of the parent. Skip, Skip tour and Close all `dismiss`. */
  readonly action: TourCardAction;
  /** The fill, as the `Button` takes it. */
  readonly variant: "primary" | "secondary" | "quiet";
  /** The visible text, which names the button. */
  readonly label: string;
}

/** Every word the tour card says, and the buttons it draws. */
export interface TourCardContent {
  /** The card's heading, which names its region. */
  readonly heading: string;
  /** The body text. */
  readonly text: string;
  /** "Step 1 of 3" while a step is current, else null. */
  readonly progress: string | null;
  /** The buttons, in reading order. */
  readonly buttons: readonly TourCardButton[];
}

/** What the card is showing, as {@link tourCardContent} reads it. */
export interface TourCardView {
  /** Where the tour is. */
  readonly state: TourState;
  /** The current step while running, else null. */
  readonly step: TourStep | null;
  /** The welcome card, offered on a first visit. */
  readonly welcome: TourCardCopy;
  /** The ending, after the last step. */
  readonly ending: TourCardCopy;
}

function wordsOf({ state, step, welcome, ending }: TourCardView): TourCardCopy {
  if (state.status === "welcome") {
    return welcome;
  }
  return state.status === "running" && step ? step : ending;
}

/** The buttons of a card that is showing: the ending's when it is neither of the others. */
function buttonsOf(
  { t }: MessageCatalogue,
  state: TourState,
): readonly TourCardButton[] {
  if (state.status === "welcome") {
    return [
      { action: "take", variant: "primary", label: t("tools.tour.take", {}) },
      {
        action: "dismiss",
        variant: "secondary",
        label: t("tools.tour.skip", {}),
      },
    ];
  }
  if (state.status === "running") {
    return [
      {
        action: "next",
        variant: "primary",
        label:
          state.step === state.steps - 1
            ? t("tools.tour.finish", {})
            : t("tools.tour.next", {}),
      },
      {
        action: "dismiss",
        variant: "quiet",
        label: t("tools.tour.skipTour", {}),
      },
    ];
  }
  return [
    { action: "dismiss", variant: "primary", label: t("tools.tour.close", {}) },
  ];
}

/**
 * What the tour card says, looked up in the catalogue key by key, so the
 * element it is drawn by holds no copy and calls no catalogue. A step's words
 * and the welcome and ending copy may be keys or plain text
 * (`resolveText`). Returns null while the tour is off, because there is no
 * card to draw.
 */
export function tourCardContent(
  messages: MessageCatalogue,
  view: TourCardView,
): TourCardContent | null {
  const { state } = view;
  if (state.status === "off") {
    return null;
  }
  const words = wordsOf(view);
  return {
    heading: resolveText(messages, words.heading),
    text: resolveText(messages, words.text),
    progress:
      state.status === "running"
        ? messages.t("tools.tour.progress", {
            step: state.step + 1,
            total: state.steps,
          })
        : null,
    buttons: buttonsOf(messages, state),
  };
}

/**
 * Makes {@link tourCardContent} for one card, kept for as long as what it
 * depends on is the same (`Object.is`): a new object would draw the card
 * again on every commit.
 */
export function createTourCardContent(): (
  messages: MessageCatalogue,
  view: TourCardView,
) => TourCardContent | null {
  const memo = memoLast<TourCardContent | null>();
  return (messages, view) =>
    memo([messages, view.state, view.step, view.welcome, view.ending], () =>
      tourCardContent(messages, view),
    );
}
