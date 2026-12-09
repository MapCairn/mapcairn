// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import type { ViewState } from "@mapcairn/core";
import { heldWhile } from "../../lit/heldWhile";

/**
 * How long the credits stay on screen by themselves once the map has
 * started, if the person does nothing with the map first.
 *
 * @internal
 */
export const ATTRIBUTION_INTRO_MS = 5000;

/**
 * How long the credits take to fade out after their first showing.
 *
 * @internal
 */
export const ATTRIBUTION_FADE_MS = 200;

/** Smaller differences than this, in degrees or zoom levels, are not a move. */
const VIEW_EPSILON = 1e-9;

/** Whether two views show the same place at the same zoom and bearing. */
function sameView(a: ViewState, b: ViewState): boolean {
  return (
    Math.abs(a.center.lat - b.center.lat) < VIEW_EPSILON &&
    Math.abs(a.center.lng - b.center.lng) < VIEW_EPSILON &&
    Math.abs(a.zoom - b.zoom) < VIEW_EPSILON &&
    Math.abs(a.bearing - b.bearing) < VIEW_EPSILON
  );
}

/** What the session is told about the map and the person. */
export interface CreditsInputs {
  /** Whether the map has started: before that there is no map to credit. */
  readonly started: boolean;
  readonly view: ViewState;
  readonly reducedMotion: boolean;
  /** Calls a listener on each zoom the person makes, and returns how to stop. */
  readonly onUserZoom: (listener: () => void) => () => void;
}

/** Where the credits stand. */
export interface CreditsState {
  /** Whether the popover is on screen, a fade included. */
  readonly open: boolean;
  /** Whether it is showing by itself, after the map started. */
  readonly intro: boolean;
  /** Whether it is fading out after that first showing. */
  readonly fading: boolean;
  /** Whether the first showing has ever started. */
  readonly introStarted: boolean;
  /** How many times it has come on screen anew, to place it afresh. */
  readonly showings: number;
  /** How many openings the person has asked for, each of which moves focus in. */
  readonly requests: number;
}

/** What the session asks of whoever draws the credits. */
export interface CreditsPorts {
  /** The state has changed. */
  changed(): void;
  /**
   * The popover is closing and has not been redrawn yet: focus that is inside
   * the credits goes back to their button.
   */
  returnFocus(): void;
}

/** The credits' behaviour over time. */
export interface CreditsSession {
  readonly state: CreditsState;
  /** Takes what is true now. The first showing, a hold and a move follow from it. */
  update(inputs: CreditsInputs): void;
  /** A press of the credits button. */
  toggle(): void;
  /** Closes at once. */
  close(): void;
  /** Closes, fading out first if the credits are showing by themselves. */
  dismiss(): void;
  /** Focus moved into the credits: during the first showing the person is reading them. */
  focusEntered(): void;
  /** Stops every timer and listener. The next `update` starts those still wanted. */
  dispose(): void;
}

/** Calls `end` after `ms`, and returns how to call it off. */
function after(ms: number, end: () => void): () => () => void {
  return () => {
    const timer = setTimeout(end, ms);
    return () => {
      clearTimeout(timer);
    };
  };
}

/**
 * The credits' behaviour, with no DOM and no framework: the first showing when
 * the map has started, and how it ends. The guidelines for
 * OpenStreetMap attribution allow credits to be collapsed only after they have
 * been seen.
 *
 * It does nothing until its first {@link CreditsSession.update}.
 */
export function createCreditsSession(ports: CreditsPorts): CreditsSession {
  let inputs: CreditsInputs | undefined;
  let open = false;
  let intro = false;
  let fading = false;
  let introShown = false;
  let introStarted = false;
  let showings = 0;
  let requests = 0;
  let openedOnView: ViewState | undefined;

  const introTimer = heldWhile();
  const introZoom = heldWhile();
  const fadeTimer = heldWhile();

  /** Shown once, when the map has started. */
  const showIntro = ({ started, view }: CreditsInputs) => {
    if (!started || introShown) {
      return;
    }
    introShown = true;
    introStarted = true;
    openedOnView = view;
    showings += 1;
    open = true;
    intro = true;
  };

  const syncTimers = ({ onUserZoom }: CreditsInputs) => {
    introTimer.sync(
      intro ? "intro" : null,
      after(ATTRIBUTION_INTRO_MS, dismiss),
    );
    introZoom.sync(intro ? onUserZoom : null, () => onUserZoom(dismiss));
    fadeTimer.sync(fading ? "fade" : null, after(ATTRIBUTION_FADE_MS, close));
  };

  /** Moving the map closes it, so it never hides what the person is looking at. */
  const closeOnMove = ({ view }: CreditsInputs) => {
    if (
      open &&
      !fading &&
      openedOnView !== undefined &&
      !sameView(view, openedOnView)
    ) {
      dismiss();
    }
  };

  /** Brings the timers and what follows from the inputs up to date. */
  const settle = () => {
    if (inputs === undefined) {
      return;
    }
    showIntro(inputs);
    syncTimers(inputs);
    closeOnMove(inputs);
  };

  const changed = () => {
    settle();
    ports.changed();
  };

  function close(): void {
    open = false;
    intro = false;
    fading = false;
    ports.returnFocus();
    changed();
  }

  function dismiss(): void {
    if (intro && inputs?.reducedMotion === false) {
      intro = false;
      fading = true;
      changed();
      return;
    }
    close();
  }

  return {
    get state() {
      return {
        open,
        intro,
        fading,
        introStarted,
        showings,
        requests,
      };
    },
    update(next) {
      inputs = next;
      settle();
    },
    toggle() {
      if (open && !fading) {
        close();
        return;
      }
      openedOnView = inputs?.view;
      introShown = true;
      showings += 1;
      requests += 1;
      intro = false;
      fading = false;
      open = true;
      changed();
    },
    close,
    dismiss,
    focusEntered() {
      if (intro) {
        intro = false;
        changed();
      }
    },
    dispose() {
      for (const running of [introTimer, introZoom, fadeTimer]) {
        running.stop();
      }
    },
  };
}
