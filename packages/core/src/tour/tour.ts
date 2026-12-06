// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import type { MapProjection } from "../ports/map";
import type { DefinitionText } from "../ports/messages";
import type { UrlStateValue } from "../ports/url";
import type {
  FocusTarget,
  SheetSection,
  SurfaceKind,
} from "../surface/surface";

/**
 * What finishes a tour step when the person does it.
 * - `layer-on`: more data layers are on than when the step began.
 * - `projection-changed`: the map shape differs from when the step began.
 * - `surface`: the named surface is open (for example `search`, which opens
 *   when the search field takes focus).
 *
 * @deprecated The first-visit tour is removed in a later release. Delete the `tour` option; there is no replacement.
 */
export type TourAdvance =
  | { readonly kind: "layer-on" }
  | { readonly kind: "projection-changed" }
  | { readonly kind: "surface"; readonly surface: SurfaceKind };

/**
 * Every `kind` of {@link TourAdvance}, for checking data that names one.
 *
 * @deprecated The first-visit tour is removed in a later release. Delete the `tour` option; there is no replacement.
 */
export const TOUR_ADVANCE_KINDS = [
  "layer-on",
  "projection-changed",
  "surface",
] as const satisfies readonly TourAdvance["kind"][];

/**
 * The sides a step's card can sit against, for checking data that names one.
 *
 * @deprecated The first-visit tour is removed in a later release. Delete the `tour` option; there is no replacement.
 */
export const TOUR_SIDES = ["start", "end"] as const;

/**
 * One step of a tour, as data. The host writes the words.
 *
 * @deprecated The first-visit tour is removed in a later release. Delete the `tour` option; there is no replacement.
 */
export interface TourStep {
  /** A stable id, for the host's own wiring. Nothing in the SDK reads it. */
  readonly id: string;
  /** A message key or plain text, read in the active language where the card and the announcement show it. */
  readonly heading: DefinitionText;
  /** As `heading`. */
  readonly text: DefinitionText;
  /** What the person does to finish the step. */
  readonly advance: TourAdvance;
  /** The registered control to ring while the step is current, if any. */
  readonly target?: FocusTarget;
  /** In the panel layout, which side the card sits against. Defaults to start. */
  readonly side?: "start" | "end";
  /**
   * Applies only when Layers is opened while this step is current: a step
   * whose action is inside the sheet puts `opens` on the step that opens it,
   * not on the step after. The section Layers opens on while the step is
   * current, so the step's action is in view without a scroll. Layers when left
   * out. Only `layers`, `basemap` and `pin` are sections of that sheet: `shapes`,
   * `settings` and `help` belong to other surfaces and open Layers.
   */
  readonly opens?: SheetSection;
}

/**
 * The app state a tour step's {@link TourAdvance} reads.
 *
 * @deprecated The first-visit tour is removed in a later release. Delete the `tour` option; there is no replacement.
 */
export interface TourSnapshot {
  /** How many data layers are on. */
  readonly layersOn: number;
  /** Whether the map is flat or a globe. */
  readonly projection: MapProjection;
  /** Which surface is open. */
  readonly surface: SurfaceKind;
}

/**
 * Where the tour is: off, showing the welcome card, on a step, or showing
 * the ending card. `step` is the index of the current step while running.
 *
 * @deprecated The first-visit tour is removed in a later release. Delete the `tour` option; there is no replacement.
 */
export type TourState =
  | { readonly status: "off" | "welcome" | "ended"; readonly step: 0 }
  | {
      readonly status: "running";
      readonly step: number;
      /** How many steps the running tour has. */
      readonly steps: number;
    };

/**
 * An event that may move the tour.
 *
 * @deprecated The first-visit tour is removed in a later release. Delete the `tour` option; there is no replacement.
 */
export type TourAction =
  | { readonly type: "offer" }
  | { readonly type: "start"; readonly steps: number }
  | { readonly type: "next" }
  | { readonly type: "close" };

/**
 * No tour on screen.
 *
 * @deprecated The first-visit tour is removed in a later release. Delete the `tour` option; there is no replacement.
 */
export const initialTourState: TourState = { status: "off", step: 0 };

const ENDED: TourState = { status: "ended", step: 0 };

/**
 * Applies an action to the tour. Pure: an action that changes nothing
 * returns the same state. `start` always begins at the first step, so Help
 * can restart a running tour; `next` past the last step shows the ending.
 *
 * @deprecated The first-visit tour is removed in a later release. Delete the `tour` option; there is no replacement.
 */
export function tourReducer(state: TourState, action: TourAction): TourState {
  switch (action.type) {
    case "offer":
      return state.status === "off" ? { status: "welcome", step: 0 } : state;
    case "start":
      return { status: "running", step: 0, steps: action.steps };
    case "next":
      if (state.status !== "running") {
        return state;
      }
      return state.step + 1 < state.steps
        ? { ...state, step: state.step + 1 }
        : ENDED;
    case "close":
      return state.status === "off" ? state : initialTourState;
    default:
      return state;
  }
}

/**
 * Whether the person has done what a step asks, comparing the app state when
 * the step began with the state now.
 *
 * @deprecated The first-visit tour is removed in a later release. Delete the `tour` option; there is no replacement.
 */
export function stepDone(
  advance: TourAdvance,
  atStart: TourSnapshot,
  now: TourSnapshot,
): boolean {
  switch (advance.kind) {
    case "layer-on":
      return now.layersOn > atStart.layersOn;
    case "projection-changed":
      return now.projection !== atStart.projection;
    case "surface":
      return now.surface === advance.surface;
    default:
      return false;
  }
}

/**
 * Whether to offer the tour on this page load: the person has not answered
 * this version, storage will remember the answer, and the address carries no
 * shared view, layers or shapes (a person following a link wants the map they
 * were sent). A link with only a basemap still gets the offer.
 * @param input - The fields, by name:
 *   - `link`: The address state read once at start.
 *
 * @deprecated The first-visit tour is removed in a later release. Delete the `tour` option; there is no replacement.
 */
export function shouldOfferTour(input: {
  readonly seen: number | null;
  readonly version: number;
  readonly link: UrlStateValue;
  readonly persistent: boolean;
}): boolean {
  const { seen, version, link, persistent } = input;
  if (!persistent || (seen !== null && seen >= version)) {
    return false;
  }
  return (
    link.view === undefined &&
    link.layers === undefined &&
    link.shapes === undefined
  );
}
