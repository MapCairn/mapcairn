// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import {
  announceTourSkipped,
  closeSurface,
  initialTourState,
  type Message,
  message,
  type SettingsStore,
  type SheetSection,
  shouldOfferTour,
  stepDone,
  type TourSnapshot,
  type TourState,
  textOrMessage,
  tourReducer,
  type UrlStateValue,
} from "@mapcairn/core";
import type { Surfaces } from "./surfaces";
import type { TourOptions, TourView } from "./types";

/** The sections of the sheet that the Layers button opens (a dropped pin's card lands on that sheet too). */
const LAYERS_SECTIONS: ReadonlySet<SheetSection> = new Set([
  "layers",
  "basemap",
  "pin",
]);

/** What the first-visit tour is built over. */
export interface TouringOptions {
  readonly tour: TourOptions | undefined;
  readonly surfaces: Surfaces;
  readonly settings: SettingsStore;
  /** The address state read when the map started, which a shared link fills. */
  readonly link: UrlStateValue;
  /** How many data layers the shared link turned on. */
  readonly layersOn: number;
  readonly announce: (message: Message) => void;
}

/**
 * The first-visit tour of one map: the welcome card, the steps and the
 * ending. A step is done when the person does what it asks, judged against the
 * state when it began, or on Next. A page with no tour has none: every call
 * does nothing.
 */
export function createTouring({
  tour,
  surfaces,
  settings,
  link,
  layersOn: layersAtStart,
  announce,
}: TouringOptions) {
  const steps = tour?.steps ?? [];
  const version = tour?.version ?? 0;
  const offered =
    tour !== undefined &&
    shouldOfferTour({
      seen: settings.get().tourSeen,
      version,
      link,
      persistent: settings.persistent,
    });
  let state: TourState = offered
    ? tourReducer(initialTourState, { type: "offer" })
    : initialTourState;
  let focusRequest = 0;
  let layersOn = layersAtStart;
  let view: TourView | undefined;

  const snapshot = (): TourSnapshot => ({
    layersOn,
    projection: settings.get().projection,
    surface: surfaces.current().surface,
  });
  let start = snapshot();

  const markSeen = (): void => {
    settings.set({ tourSeen: version });
  };
  /** Shows another card or step, which is judged from the state it began in. */
  const move = (next: TourState): void => {
    state = next;
    start = snapshot();
    view = undefined;
  };
  const askForFocus = (): void => {
    focusRequest += 1;
    view = undefined;
  };

  /** Starts at the first step and asks for focus, which the answer is stored for. */
  const begin = (): void => {
    if (steps.length === 0) {
      return;
    }
    move(tourReducer(state, { type: "start", steps: steps.length }));
    askForFocus();
    markSeen();
  };
  /** Moves on from the step at `index`, which the person has done, and says where to. */
  const advanceFrom = (index: number): void => {
    const following = steps[index + 1];
    move(tourReducer(state, { type: "next" }));
    announce(
      following
        ? message("tools.tour.stepAnnouncement", {
            progress: message("tools.tour.progress", {
              step: index + 2,
              total: steps.length,
            }),
            heading: textOrMessage(following.heading),
            text: textOrMessage(following.text),
          })
        : message("tools.tour.finished", {}),
    );
  };

  return {
    /** Moves on when the person has done what the current step asks. */
    evaluate: (): void => {
      if (state.status === "welcome") {
        // Someone who turns a layer on unprompted has found what the tour is for.
        if (stepDone({ kind: "layer-on" }, start, snapshot())) {
          move(tourReducer(state, { type: "close" }));
          markSeen();
        }
        return;
      }
      if (state.status !== "running") {
        return;
      }
      const current = steps[state.step];
      if (current && stepDone(current.advance, start, snapshot())) {
        advanceFrom(state.step);
      }
    },
    layersChanged: (count: number): void => {
      layersOn = count;
    },
    /**
     * The section the current step asks the Layers sheet to open on, if it
     * asks. A section the Layers button does not open (`shapes`, `settings`
     * and `help`, which belong to other surfaces) opens Layers.
     */
    sectionToOpen: (): SheetSection | undefined => {
      const opens =
        state.status === "running" ? steps[state.step]?.opens : undefined;
      return opens === undefined || LAYERS_SECTIONS.has(opens)
        ? opens
        : "layers";
    },
    take: (): void => {
      begin();
    },
    /** Starts at the first step from Help, over whatever surface is open. */
    restart: (): void => {
      if (steps.length > 0) {
        surfaces.dispatch(closeSurface());
      }
      begin();
    },
    next: (): void => {
      if (state.status !== "running") {
        return;
      }
      move(tourReducer(state, { type: "next" }));
      askForFocus();
    },
    skip: (): void => {
      if (state.status === "off") {
        return;
      }
      move(tourReducer(state, { type: "close" }));
      markSeen();
      announce(announceTourSkipped());
    },
    close: (): void => {
      if (state.status !== "off") {
        move(tourReducer(state, { type: "close" }));
      }
    },
    view: (): TourView => {
      view ??= {
        state,
        step: state.status === "running" ? (steps[state.step] ?? null) : null,
        focusRequest,
      };
      return view;
    },
  };
}

/** The tour of one map. */
export type Touring = ReturnType<typeof createTouring>;
