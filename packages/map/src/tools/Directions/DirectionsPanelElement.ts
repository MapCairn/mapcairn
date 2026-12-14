// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import type {
  Bounds,
  LatLng,
  MessageCatalogue,
  ReadingDirection,
  SearchProvider,
  TravelMode,
} from "@mapcairn/core";
import {
  html,
  nothing,
  type PropertyDeclarations,
  render,
  type TemplateResult,
} from "lit";
import { html as staticHtml } from "lit/static-html.js";
import { ComposedElements } from "../../lit/composedElements";
import { drawIcon, type IconDrawing } from "../../lit/drawIcon";
import {
  BICYCLE_ICON,
  CAR_ICON,
  FOOTPRINTS_ICON,
  PATH_ICON,
  TRASH_ICON,
  WARNING_ICON,
} from "../../lit/icons.generated";
import { defineUnderFreeName, PrivateElement } from "../../lit/PrivateElement";
import type { HeadingLevel } from "../../panels/Section/headingLevel";
import { headingTag } from "../../panels/Section/sectionTemplate";
import { buttonTemplate } from "../../ui/Button/buttonTemplate";
import { icon as iconClass } from "../../ui/Icon/Icon.css";
import { iconTemplate } from "../../ui/Icon/iconTemplate";
import type { Announce } from "../../ui/LiveRegion";
import * as segmented from "../../ui/SegmentedControl/SegmentedControl.css";
import {
  defineSegmentedControl,
  type SegmentedControlElement,
} from "../../ui/SegmentedControl/SegmentedControlElement";
import { visuallyHidden } from "../../ui/VisuallyHidden/VisuallyHidden.css";
import { actKeepingFocus } from "./actKeepingFocus";
import {
  actions,
  choice,
  choices,
  elementHost,
  errorIcon,
  group,
  groupHeading,
  hint,
  panel,
  statusLine,
} from "./Directions.css";
import {
  type DirectionsResultElement,
  defineDirectionsResult,
} from "./DirectionsResultElement";
import {
  type DirectionsStopsElement,
  defineDirectionsStops,
} from "./DirectionsStopsElement";
import {
  areaButton,
  type ErrorContent,
  type PanelContent,
  type PanelStatus,
  routeBusy,
  type StopsContent,
} from "./directionsContent";
import type { DirectionsState } from "./directionsSession";
import {
  definePlaceSearch,
  type PlaceSearchElement,
} from "./PlaceSearchElement";
import type { PlaceSearchContent } from "./placeSearchContent";
import { resultShown, revealResult } from "./resultReveal";

/** A way of travelling's icon as a node the segmented control places, hidden from assistive technology. */
function modeIcon(drawing: IconDrawing): HTMLElement {
  const node = document.createElement("span");
  node.className = segmented.icon;
  node.setAttribute("aria-hidden", "true");
  render(drawIcon(drawing, iconClass), node);
  return node;
}

/**
 * The directions tool's panel, drawn as a private element: the stops, the way
 * of travelling, "Get route", the place search, the travel time areas, the
 * status block (loading, a failure or the result) and "Clear directions". The
 * stops, the place search, the result card and the travel mode switch are
 * private elements of this copy of the package, each made once while it is
 * drawn, and `updateComplete` waits for them.
 *
 * It holds no copy and no directions state: its parent hands it the words
 * (`panelContent`, `stopsContent`, `placeSearchContent`, `panelStatus`), the
 * state the buttons read and the narrow ports of the place search, and is told
 * by the callback properties what a person did. When a result or a failure
 * appears, and when the motion preference changes while one is on show, it
 * brings the status block into view, once all it composes has drawn, because
 * what is above the block sets how far there is to scroll. Removing a stop
 * or pressing Clear puts focus on the Stops heading, and Cancel and Try again
 * put it on the button that asked, so focus is never left with the button that went away.
 */
export class DirectionsPanelElement extends PrivateElement {
  static override properties: PropertyDeclarations = {
    idPrefix: { attribute: false },
    headingLevel: { attribute: false },
    content: { attribute: false },
    stopsWords: { attribute: false },
    searchWords: { attribute: false },
    status: { attribute: false },
    state: { attribute: false },
    mode: { attribute: false },
    direction: { attribute: false },
    reducedMotion: { attribute: false },
    searchProvider: { attribute: false },
    messages: { attribute: false },
    announce: { attribute: false },
  };

  /** Begins the ids that name the groups, so two panels never share one. */
  declare idPrefix: string;
  /** The level of the group headings. */
  declare headingLevel: HeadingLevel;
  /** The fixed words. */
  declare content: PanelContent;
  /** The Stops group's words and rows, and whether the list is full. */
  declare stopsWords: StopsContent;
  /** The place search's words, or null where there is no place search. */
  declare searchWords: PlaceSearchContent | null;
  /** What the status block shows. */
  declare status: PanelStatus;
  /** Where the directions stand, which the buttons follow. */
  declare state: DirectionsState;
  /** The chosen way of travelling. */
  declare mode: TravelMode;
  /** The page's reading direction, which the mode switch's arrow keys follow. */
  declare direction: ReadingDirection;
  /** Whether the result is brought into view with no animation. */
  declare reducedMotion: boolean;
  /** The provider of the place search. */
  declare searchProvider: SearchProvider;
  /** Whether the device says it is online, which words a place search that got no answer. */
  online: boolean | undefined = undefined;
  /** The catalogue the place search words each place with. */
  declare messages: MessageCatalogue;
  /** Speaks the place search's outcomes. */
  declare announce: Announce;

  /** Returns the box to favour places inside, read as each search starts. */
  getBias: (() => Bounds | undefined) | undefined = undefined;
  /** Called by the button that adds a stop at the map centre. */
  addAtCentre: (() => void) | undefined = undefined;
  /** Called by the button that adds the dropped pin. */
  addPin: (() => void) | undefined = undefined;
  /** Called by a row's Move up (`-1`) and Move down (`1`). */
  moveStop: ((id: string, by: -1 | 1) => void) | undefined = undefined;
  /** Called by a row's Remove, before focus goes to the Stops heading. */
  removeStop: ((id: string) => void) | undefined = undefined;
  /** Called with a place chosen from the search. */
  addStop: ((centre: LatLng, label: string) => void) | undefined = undefined;
  /** Called with the way of travelling a person picked. */
  setMode: ((mode: TravelMode) => void) | undefined = undefined;
  /** Called by Get route. */
  requestRoute: (() => void) | undefined = undefined;
  /** Called with the travel time of the area button pressed. */
  requestArea: ((minutes: number) => void) | undefined = undefined;

  /** Whether the provider can find travel time areas. Without it the panel offers none. */
  canFindAreas = true;
  /** Called by Try again. */
  retry: (() => void) | undefined = undefined;
  /** Called by Cancel. */
  cancel: (() => void) | undefined = undefined;
  /** Called by Clear directions. */
  clear: (() => void) | undefined = undefined;

  readonly #composed = new ComposedElements();
  readonly #modes = this.#modeSwitch();
  /** Each way of travelling's icon, made once so the switch keeps the same nodes. */
  readonly #modeIcons: Readonly<Record<TravelMode, HTMLElement>> = {
    drive: modeIcon(CAR_ICON),
    walk: modeIcon(FOOTPRINTS_ICON),
    cycle: modeIcon(BICYCLE_ICON),
  };
  /** The motion preference a result on show was brought into view with, or undefined with none on show. */
  #revealedWith: boolean | undefined = undefined;

  constructor() {
    super();
    this.idPrefix = "";
    this.headingLevel = 3;
    this.content = {
      routeHeading: "",
      travelMode: "",
      modes: [],
      getRoute: "",
      cancel: "",
      needTwo: "",
      areaHeading: "",
      areaHint: "",
      areas: [],
      note: "",
      tryAgain: "",
      clear: "",
    };
    this.stopsWords = {
      heading: "",
      hint: "",
      rows: [],
      addAtCentre: "",
      addPin: null,
      full: false,
      fullHint: null,
    };
    this.searchWords = null;
    this.status = { kind: "none" };
    this.state = { status: "idle" };
    this.mode = "drive";
    this.direction = "ltr";
    this.reducedMotion = false;
  }

  /** Resolves when this and the elements it composes have drawn. */
  protected override async getUpdateComplete(): Promise<boolean> {
    const done = await super.getUpdateComplete();
    await Promise.all([this.#composed.settled(), this.#modes.updateComplete]);
    return done;
  }

  protected override willUpdate(): void {
    const control = this.#modes;
    control.label = this.content.travelMode;
    control.options = this.content.modes.map(({ value, label }) => ({
      value,
      label,
      icon: this.#modeIcons[value],
    }));
    control.value = this.mode;
    control.direction = this.direction;
  }

  protected override updated(): void {
    const shownWith = resultShown(this.state) ? this.reducedMotion : undefined;
    if (shownWith === this.#revealedWith) {
      return;
    }
    this.#revealedWith = shownWith;
    if (shownWith !== undefined) {
      void this.#reveal();
    }
  }

  /** The parts are written with no space between their tags, so the panel's text holds none of its own. */
  protected override render(): unknown {
    this.#composed.begin();
    const parts = html`<div class=${panel} data-testid="directions-panel">${this.#search()}${this.#stops()}${this.#route()}<div data-testid="directions-status">${this.#status()}</div>${this.#areas()}${this.#clear()}</div>`;
    this.#composed.end();
    return parts;
  }

  /** The Stops heading, which stays while Clear directions comes and goes. */
  #stopsHeading(): HTMLElement | null {
    return this.querySelector<HTMLElement>(`[id="${this.idPrefix}-stops"]`);
  }

  #stops(): DirectionsStopsElement {
    const stops = this.#composed.take<DirectionsStopsElement>(
      "stops",
      defineDirectionsStops,
    );
    stops.className = elementHost;
    stops.headingId = `${this.idPrefix}-stops`;
    stops.headingLevel = this.headingLevel;
    stops.content = this.stopsWords;
    stops.addAtCentre = () => this.addAtCentre?.();
    stops.addPin = () => this.addPin?.();
    stops.moveStop = (id, by) => this.moveStop?.(id, by);
    stops.removeStop = (id) =>
      actKeepingFocus(() => this.removeStop?.(id), stops.heading);
    return stops;
  }

  #route(): TemplateResult {
    const { content } = this;
    const headingId = `${this.idPrefix}-route`;
    const tag = headingTag(this.headingLevel);
    const needsTwo = this.stopsWords.rows.length < 2;
    // The heading is hidden: the controls name themselves, and the room matters on a half-height sheet.
    return html`<section class=${group} aria-labelledby=${headingId}>${staticHtml`<${tag} id=${headingId} class=${visuallyHidden}>${content.routeHeading}</${tag}>`}${this.#modes}<div class=${actions}>${buttonTemplate(
      {
        variant: "primary",
        icon: PATH_ICON,
        label: content.getRoute,
        disabled: needsTwo,
        busy: routeBusy(this.state),
        testId: "directions-get-route",
        onClick: () => this.requestRoute?.(),
      },
    )}${this.state.status === "loading" ? this.#cancelButton() : nothing}</div>${needsTwo ? html`<p class=${hint}>${content.needTwo}</p>` : nothing}</section>`;
  }

  /**
   * The control the person used to ask: the button of the travel time for an
   * area request, which needs one stop, and Get route otherwise. It stays
   * while Cancel and Try again come and go.
   */
  #requestControl(): HTMLElement | null {
    const { state } = this;
    const area =
      (state.status === "loading" || state.status === "error") &&
      state.request === "area" &&
      state.minutes !== undefined;
    const testId = area
      ? `directions-area-${state.minutes}`
      : "directions-get-route";
    return this.querySelector<HTMLElement>(`[data-testid="${testId}"]`);
  }

  #cancelButton(): TemplateResult {
    return buttonTemplate({
      variant: "quiet",
      label: this.content.cancel,
      testId: "directions-cancel",
      onClick: () =>
        actKeepingFocus(() => this.cancel?.(), this.#requestControl()),
    });
  }

  #search(): PlaceSearchElement | typeof nothing {
    const words = this.searchWords;
    if (words === null) {
      return nothing;
    }
    const search = this.#composed.take<PlaceSearchElement>(
      "search",
      definePlaceSearch,
    );
    search.className = elementHost;
    search.headingId = `${this.idPrefix}-search`;
    search.headingLevel = this.headingLevel;
    search.content = words;
    search.full = this.stopsWords.full;
    search.searchProvider = this.searchProvider;
    search.online = this.online;
    search.messages = this.messages;
    search.announce = this.announce;
    search.getBias = () => this.getBias?.();
    search.addStop = (centre, label) => this.addStop?.(centre, label);
    return search;
  }

  #areas(): TemplateResult | typeof nothing {
    if (!this.canFindAreas) {
      return nothing;
    }
    const { content } = this;
    const headingId = `${this.idPrefix}-area`;
    const tag = headingTag(this.headingLevel);
    const noStop = this.stopsWords.rows.length === 0;
    return html`<section class=${group} aria-labelledby=${headingId}>${staticHtml`<${tag} id=${headingId} class=${groupHeading}>${content.areaHeading}</${tag}>`}<p class=${hint}>${content.areaHint}</p><div class=${choices} data-testid="directions-area-actions">${content.areas.map(
      ({ minutes, label, description }) => {
        const { busy, pressed } = areaButton(this.state, minutes);
        return buttonTemplate({
          variant: "secondary",
          label,
          className: choice,
          ariaLabel: description,
          disabled: noStop,
          busy,
          pressed,
          testId: `directions-area-${minutes}`,
          onClick: () => this.requestArea?.(minutes),
        });
      },
    )}</div><p class=${hint} data-testid="directions-note">${content.note}</p></section>`;
  }

  #status(): unknown {
    const { status } = this;
    switch (status.kind) {
      case "none":
        return nothing;
      case "loading":
        return html`<p class=${hint} data-testid="directions-loading">${status.text}</p>`;
      case "error":
        return this.#failure(status.error);
      case "result": {
        const card = this.#composed.take<DirectionsResultElement>(
          "result",
          defineDirectionsResult,
        );
        card.className = elementHost;
        card.content = status.content;
        return card;
      }
    }
  }

  #failure(error: ErrorContent): TemplateResult {
    return html`<div class=${group} data-testid="directions-error"><p class=${statusLine}>${iconTemplate({ icon: WARNING_ICON, className: errorIcon })}<span>${error.message}</span></p>${error.retryable ? this.#tryAgain() : nothing}</div>`;
  }

  #tryAgain(): TemplateResult {
    return html`<div class=${actions}>${buttonTemplate({
      variant: "secondary",
      label: this.content.tryAgain,
      testId: "directions-retry",
      onClick: () =>
        actKeepingFocus(() => this.retry?.(), this.#requestControl()),
    })}</div>`;
  }

  #clear(): TemplateResult | typeof nothing {
    if (this.stopsWords.rows.length === 0) {
      return nothing;
    }
    return html`<div class=${actions}>${buttonTemplate({
      variant: "quiet",
      icon: TRASH_ICON,
      label: this.content.clear,
      testId: "directions-clear",
      onClick: () =>
        actKeepingFocus(() => this.clear?.(), this.#stopsHeading()),
    })}</div>`;
  }

  /**
   * Brings the status block into view once everything has drawn, unless the
   * panel or what it was to show has gone by then.
   */
  async #reveal(): Promise<void> {
    await this.updateComplete;
    if (!this.isConnected || !resultShown(this.state)) {
      return;
    }
    revealResult(
      this.querySelector('[data-testid="directions-status"]'),
      this.reducedMotion,
    );
  }

  /** The travel mode switch of this copy of the package, reporting through `choose`. */
  #modeSwitch(): SegmentedControlElement {
    const control = document.createElement(
      defineSegmentedControl(),
    ) as SegmentedControlElement;
    control.className = segmented.group;
    control.setAttribute("data-testid", "directions-mode");
    control.itemTestId = "directions-mode";
    control.choose = (value) => this.setMode?.(value as TravelMode);
    return control;
  }
}

let tag: string | undefined;

/** Defines the element once for this copy of the package, and names it. */
export function defineDirectionsPanel(): string {
  tag ??= defineUnderFreeName("directions-panel", DirectionsPanelElement);
  return tag;
}
