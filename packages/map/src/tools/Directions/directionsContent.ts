// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import {
  AREA_MINUTES,
  type DirectionStop,
  formatArea,
  formatDistance,
  formatDuration,
  formatFixed,
  type LatLng,
  MAX_DIRECTION_STOPS,
  type Message,
  type MessageCatalogue,
  message,
  type RoutingRequestKind,
  routingErrorMessage,
  stopLetter,
  TRAVEL_MODES,
  type TravelMode,
  travelModeLabel,
  travelModeParticiple,
  type UnitSystem,
} from "@mapcairn/core";
import type {
  DirectionsFailure,
  DirectionsOutcome,
  DirectionsState,
} from "./directionsSession";

/** Words the catalogue writes for a whole message. */
type Format = (said: Message) => string;

/**
 * A sentence with `{name}` slots and the text for each, so the one that draws
 * it can put every figure in an element of its own (an isolate that keeps a
 * figure in order inside right-to-left text) without splitting the sentence
 * itself.
 */
export interface SlottedText {
  /** The sentence as the catalogue words it, with a `{name}` where a figure goes. */
  readonly template: string;
  /** The text for each slot. */
  readonly slots: Readonly<Record<string, string>>;
}

/** What a button of a stop's row says and whether it can be used. */
export interface StopButton {
  /** The accessible name, which names the stop by its letter. */
  readonly label: string;
  /** Whether the stop cannot go that way. */
  readonly disabled: boolean;
}

/** One stop of the list. */
export interface StopRowContent {
  /** The stop's id, to act on it. */
  readonly id: string;
  /** The letter it is known by on the map and in the list. */
  readonly letter: string;
  /** What a screen reader hears before the name: "Stop A:". */
  readonly prefix: string;
  /** The stop's name, or its coordinates, which are a figure and so kept in order. */
  readonly name: { readonly text: string; readonly figure: boolean };
  readonly moveUp: StopButton;
  readonly moveDown: StopButton;
  readonly remove: { readonly label: string };
}

/** A way of travelling the person can choose. */
export interface ModeOption {
  readonly value: TravelMode;
  readonly label: string;
}

/** A travel time the person can ask the area for. */
export interface AreaOption {
  /** The travel time, in minutes. */
  readonly minutes: number;
  /** The button's visible text. */
  readonly label: string;
  /** What a screen reader hears for the button. */
  readonly description: string;
}

/** The legs of a route through more than two stops. */
export interface LegsContent {
  /** The list's accessible name. */
  readonly label: string;
  /** One line for each pair of consecutive stops. */
  readonly items: readonly SlottedText[];
}

/** A route that is on the map, in words. */
export interface RouteResultContent {
  readonly kind: "route";
  /** The distance and the time: "{distance}, {duration}". */
  readonly figures: SlottedText;
  /** How the route was found and through how many stops. */
  readonly summary: string;
  /** Each leg, or null for a route of one leg, which is the route itself. */
  readonly legs: LegsContent | null;
}

/** A travel-time area that is on the map, in words. */
export interface AreaResultContent {
  readonly kind: "area";
  /** The travel time and how it was worked out: "{minutes} driving". */
  readonly figures: SlottedText;
  /** How big the area is: "Reaches an area of {area} from stop A." */
  readonly reach: SlottedText;
}

/** What the result says. */
export type ResultContent = RouteResultContent | AreaResultContent;

/** A failure in words, and whether to offer to ask again. */
export interface ErrorContent {
  /** What went wrong and what to do next. */
  readonly message: string;
  /** Whether asking again may work: a service that is busy or out of reach. */
  readonly retryable: boolean;
}

/** Every word of the panel that does not depend on the directions. */
export interface PanelContent {
  /** The route group's heading, which is not shown. */
  readonly routeHeading: string;
  /** The travel mode switch's accessible name. */
  readonly travelMode: string;
  readonly modes: readonly ModeOption[];
  readonly getRoute: string;
  readonly cancel: string;
  /** Says a route needs two stops. */
  readonly needTwo: string;
  readonly areaHeading: string;
  readonly areaHint: string;
  readonly areas: readonly AreaOption[];
  /** What a request sends and to whom. */
  readonly note: string;
  readonly tryAgain: string;
  readonly clear: string;
}

/** What the panel's status block shows. */
export type PanelStatus =
  | { readonly kind: "none" }
  | { readonly kind: "loading"; readonly text: string }
  | { readonly kind: "error"; readonly error: ErrorContent }
  | { readonly kind: "result"; readonly content: ResultContent };

/** The failures a second request may get past. A route that cannot be found stays so. */
const RETRYABLE: ReadonlySet<DirectionsFailure> = new Set([
  "network",
  "rate-limited",
]);

/** Decimals in the coordinates that name a stop nobody named: about ten metres. */
const STOP_DECIMALS = 4;

/** The name of a stop that was tapped, not searched for: its position, short. */
function positionName(position: LatLng): string {
  return `${formatFixed(position.lat, STOP_DECIMALS)}, ${formatFixed(position.lng, STOP_DECIMALS)}`;
}

/** The rows of the stop list, with every word looked up by key. */
export function stopRows(
  { t }: MessageCatalogue,
  stops: readonly DirectionStop[],
): StopRowContent[] {
  return stops.map((stop, index) => {
    const letter = stopLetter(index);
    return {
      id: stop.id,
      letter,
      prefix: t("tools.directions.stopPrefix", { letter }),
      name:
        stop.label === undefined
          ? { text: positionName(stop.position), figure: true }
          : { text: stop.label, figure: false },
      moveUp: {
        label: t("tools.directions.moveUp", { letter }),
        disabled: index === 0,
      },
      moveDown: {
        label: t("tools.directions.moveDown", { letter }),
        disabled: index === stops.length - 1,
      },
      remove: { label: t("tools.directions.remove", { letter }) },
    };
  });
}

/** The Stops group: its words, its rows and the buttons that add a stop. */
export interface StopsContent {
  /** The group's heading. */
  readonly heading: string;
  /** What to do to add a stop. */
  readonly hint: string;
  /** The rows of the list, none while there are no stops. */
  readonly rows: readonly StopRowContent[];
  /** The text of the button that adds a stop at the map centre. */
  readonly addAtCentre: string;
  /** The text of the button that adds the dropped pin, or null when there is no pin. */
  readonly addPin: string | null;
  /** Whether no stop can be added: the adding buttons are disabled. */
  readonly full: boolean;
  /** Says no more stops fit, or null while they do. */
  readonly fullHint: string | null;
}

/** What {@link stopsContent} reads besides the stops. */
export interface StopsOptions {
  /** Whether the list holds as many stops as it can. */
  readonly full: boolean;
  /** Whether a pin has been dropped, which can be added as a stop. */
  readonly hasPin: boolean;
}

/** The Stops group, with every word looked up by key. */
export function stopsContent(
  messages: MessageCatalogue,
  stops: readonly DirectionStop[],
  { full, hasPin }: StopsOptions,
): StopsContent {
  const { t } = messages;
  return {
    heading: t("tools.directions.stops", {}),
    hint: t("tools.directions.stopsHint", {}),
    rows: stopRows(messages, stops),
    addAtCentre: t("tools.directions.addAtCentre", {}),
    addPin: hasPin ? t("tools.directions.addPin", {}) : null,
    full,
    fullHint: full
      ? t("tools.directions.full", { max: MAX_DIRECTION_STOPS })
      : null,
  };
}

/** The ways of travelling, in the order the choice shows them. */
export function modeOptions(format: Format): ModeOption[] {
  return TRAVEL_MODES.map((value) => ({
    value,
    label: format(travelModeLabel(value)),
  }));
}

/** The travel times the area can be asked for. */
export function areaOptions({ plural }: MessageCatalogue): AreaOption[] {
  return AREA_MINUTES.map((minutes) => ({
    minutes,
    label: plural("duration.short.minute", { count: minutes }),
    description: plural("tools.directions.showArea", { count: minutes }),
  }));
}

/** Whether Get route shows it is working: only while a route is being found. */
export function routeBusy(state: DirectionsState): boolean {
  return state.status === "loading" && state.request === "route";
}

/**
 * How the button for one travel time looks: busy while that time is being
 * found, pressed while that time's area is on the map.
 */
export function areaButton(
  state: DirectionsState,
  minutes: number,
): { readonly busy: boolean; readonly pressed: boolean } {
  return {
    busy:
      state.status === "loading" &&
      state.request === "area" &&
      state.minutes === minutes,
    pressed:
      state.status === "done" &&
      state.result.kind === "area" &&
      state.result.minutes === minutes,
  };
}

/** What is said while a request runs. */
export function loadingText(
  { t }: MessageCatalogue,
  request: RoutingRequestKind,
): string {
  return request === "route"
    ? t("tools.directions.findingRoute", {})
    : t("tools.directions.findingArea", {});
}

/** A failure in the words for its request, and whether Try again is offered. */
export function errorContent(
  format: Format,
  kind: DirectionsFailure,
  request: RoutingRequestKind,
): ErrorContent {
  return {
    message: format(routingErrorMessage(kind, request)),
    retryable: RETRYABLE.has(kind),
  };
}

function routeContent(
  messages: MessageCatalogue,
  format: Format,
  result: Extract<DirectionsOutcome, { kind: "route" }>,
  units: UnitSystem,
): RouteResultContent {
  const { t } = messages;
  const how = format(travelModeParticiple(result.mode));
  const figures = (distance: number, duration: number) => ({
    distance: formatDistance(distance, units, messages),
    duration: format(formatDuration(duration)),
  });
  return {
    kind: "route",
    figures: {
      template: t("common.commaJoined", {
        first: "{distance}",
        second: "{duration}",
      }),
      slots: figures(result.distance, result.duration),
    },
    summary: messages.plural("tools.directions.routeSummary", {
      mode: format(travelModeLabel(result.mode)),
      how,
      count: result.stops.length,
    }),
    legs:
      result.legs.length > 1
        ? {
            label: t("tools.directions.legs", {}),
            items: result.legs.map((leg, index) => ({
              template: t("tools.directions.leg", {
                from: stopLetter(index),
                to: stopLetter(index + 1),
                distance: "{distance}",
                duration: "{duration}",
              }),
              slots: figures(leg.properties.distance, leg.properties.duration),
            })),
          }
        : null,
  };
}

function areaContent(
  messages: MessageCatalogue,
  format: Format,
  result: Extract<DirectionsOutcome, { kind: "area" }>,
  units: UnitSystem,
): AreaResultContent {
  const { t } = messages;
  return {
    kind: "area",
    figures: {
      template: t("common.followedBy", {
        first: "{minutes}",
        second: format(travelModeParticiple(result.mode)),
      }),
      slots: {
        minutes: format(
          message("duration.short.minute", { count: result.minutes }),
        ),
      },
    },
    reach: {
      template: t("tools.directions.reachesArea", { area: "{area}" }),
      slots: { area: formatArea(result.size, units, messages) },
    },
  };
}

/**
 * What the result says: the figures of a route or an area as sentences with a
 * slot for each, in the units given, every word looked up by key in the
 * catalogue.
 */
export function resultContent(
  messages: MessageCatalogue,
  format: Format,
  result: DirectionsOutcome,
  units: UnitSystem,
): ResultContent {
  return result.kind === "route"
    ? routeContent(messages, format, result, units)
    : areaContent(messages, format, result, units);
}

/**
 * The panel's fixed words, looked up by key. A host's own `note` takes the
 * place of the catalogue's, which does not name the service.
 */
export function panelContent(
  messages: MessageCatalogue,
  format: Format,
  note: string | undefined,
): PanelContent {
  const { t } = messages;
  return {
    routeHeading: t("tools.directions.route", {}),
    travelMode: t("tools.directions.travelMode", {}),
    modes: modeOptions(format),
    getRoute: t("tools.directions.getRoute", {}),
    cancel: t("tools.directions.cancel", {}),
    needTwo: t("tools.directions.needTwo", {}),
    areaHeading: t("tools.directions.areaHeading", {}),
    areaHint: t("tools.directions.areaHint", {}),
    areas: areaOptions(messages),
    note: note ?? t("tools.directions.note", {}),
    tryAgain: t("tools.tryAgain", {}),
    clear: t("tools.directions.clear", {}),
  };
}

/** What the status block says of where the directions stand. */
export function panelStatus(
  messages: MessageCatalogue,
  format: Format,
  state: DirectionsState,
  units: UnitSystem,
): PanelStatus {
  switch (state.status) {
    case "idle":
      return { kind: "none" };
    case "loading":
      return { kind: "loading", text: loadingText(messages, state.request) };
    case "error":
      return {
        kind: "error",
        error: errorContent(format, state.kind, state.request),
      };
    case "done":
      return {
        kind: "result",
        content: resultContent(messages, format, state.result, units),
      };
  }
}
