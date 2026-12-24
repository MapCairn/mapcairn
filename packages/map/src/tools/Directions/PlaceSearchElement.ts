// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import {
  announceStopLimit,
  type Bounds,
  type LatLng,
  MAX_DIRECTION_STOPS,
  type MessageCatalog,
  type SearchFailure,
  type SearchProvider,
  type SearchResult,
} from "@mapcairn/core";
import {
  html,
  nothing,
  type PropertyDeclarations,
  type TemplateResult,
} from "lit";
import { html as staticHtml } from "lit/static-html.js";
import { MAGNIFYING_GLASS_ICON, WARNING_ICON } from "../../lit/icons.generated";
import { defineUnderFreeName } from "../../lit/PrivateElement";
import { SectionElement } from "../../panels/Section/SectionElement";
import { headingTag } from "../../panels/Section/sectionTemplate";
import { buttonTemplate } from "../../ui/Button/buttonTemplate";
import { iconTemplate } from "../../ui/Icon/iconTemplate";
import { iconButtonTemplate } from "../../ui/IconButton/iconButtonTemplate";
import type { Announce } from "../../ui/LiveRegion";
import { visuallyHidden } from "../../ui/VisuallyHidden/VisuallyHidden.css";
import { NO_SEARCH_ERROR_WORDS } from "../SearchPill/searchErrorWords";
import {
  createSearchSession,
  MIN_SEARCH_LENGTH,
  type SearchSession,
} from "../SearchPill/searchSession";
import {
  errorIcon,
  group,
  hint,
  resultList,
  searchInput,
  searchRow,
  searchSubmit,
  statusLine,
} from "./Directions.css";
import { addPlaceLabel, type PlaceSearchContent } from "./placeSearchContent";

/**
 * The Directions place search, drawn as a private element: a `section` named
 * by its heading, holding a named form with a text box and a Search button,
 * and below them the places found as buttons that add a stop, or a line that
 * nothing matched or that search is unavailable, with Retry.
 *
 * The heading names the group for a screen reader and is not drawn, because
 * the placeholder already says what the box is for. The Search button is an
 * icon inside the box at its end, so the two read as one field.
 *
 * It owns the search: it makes a search session (`searchSession`) and reads
 * it. Its parent hands it the words (`placeSearchContent`), the provider, the
 * catalog and the announcer, which the session reads as it needs them, and
 * `addStop` for the place a person chose. Set the ports and `addStop` before
 * the first draw. The provider, the catalog and the announcer are plain
 * fields read when a search needs them, so changing one redraws nothing: a
 * parent that changes the catalog sets `content` with it, which redraws the
 * place buttons in the new words.
 *
 * Nothing is sent while the text is typed, because the OpenStreetMap
 * Foundation's Nominatim policy forbids client-side autocomplete: the form
 * submits, by Enter or the button, and only a chosen result adds a stop.
 * While `full` is set no stop can be added, so the Search button and the
 * place buttons are `aria-disabled` and do nothing, and Enter does not search.
 * A place that was chosen empties the box and the list, and the focus goes to
 * the heading, so a phone does not open its keyboard over the stops.
 */
export class PlaceSearchElement extends SectionElement {
  static override properties: PropertyDeclarations = {
    ...SectionElement.properties,
    content: { attribute: false },
    full: { attribute: false },
  };

  /** Every fixed word of the group. */
  declare content: PlaceSearchContent;
  /** Whether no more stops fit, which disables searching and adding. */
  declare full: boolean;
  /** The provider that finds places for a submitted search. */
  declare searchProvider: SearchProvider;
  /** The catalog that words a coordinate result and each place button. */
  declare messages: MessageCatalog;
  /** Speaks a message through the app-wide announcer. */
  declare announce: Announce;

  /** Returns the box to favor results inside, read once as each search starts. */
  getBias: (() => Bounds | undefined) | undefined = undefined;
  /** Called with the center and the label of the place a person chose. */
  addStop: ((center: LatLng, label: string) => void) | undefined = undefined;

  /** Whether the device says it is online, read when a search gets no answer. */
  online = true;

  readonly #search: SearchSession = createSearchSession({
    provider: () => this.searchProvider,
    announce: () => this.announce,
    messages: () => this.messages,
    getBias: () => this.getBias?.(),
    onPick: () => undefined,
    isOffline: () => !this.online,
  });

  #stopListening: (() => void) | undefined = undefined;

  constructor() {
    super();
    this.content = {
      heading: "",
      form: "",
      input: "",
      placeholder: "",
      submit: "",
      nothingMatched: "",
      errors: NO_SEARCH_ERROR_WORDS,
      retry: "",
      placesFound: "",
    };
    this.full = false;
  }

  override connectedCallback(): void {
    super.connectedCallback();
    this.#stopListening = this.#search.subscribe(() => this.requestUpdate());
    this.requestUpdate();
  }

  /**
   * Stops listening, so a re-join does not stack listeners, and drops a search
   * that was under way with its text kept, so the group is not left busy if it
   * is put back.
   */
  override disconnectedCallback(): void {
    super.disconnectedCallback();
    this.#stopListening?.();
    this.#stopListening = undefined;
    this.#search.settle(this.#search.getSnapshot().query);
  }

  protected override render(): unknown {
    const { content, full } = this;
    const { query, state } = this.#search.getSnapshot();
    const tag = headingTag(this.headingLevel);
    return html`<section class=${group} aria-labelledby=${this.headingId}>
      ${staticHtml`<${tag} id=${this.headingId} tabindex="-1" class=${visuallyHidden}>${content.heading}</${tag}>`}
      <form
        aria-label=${content.form}
        class=${group}
        @submit=${this.#onSubmit}
      >
        <div class=${searchRow} @click=${this.#onRowClick}>
          <input
            class=${searchInput}
            type="text"
            aria-label=${content.input}
            placeholder=${content.placeholder}
            autocomplete="off"
            autocapitalize="off"
            spellcheck="false"
            enterkeyhint="search"
            .value=${query}
            data-testid="directions-search-input"
            @input=${this.#onInput}
          />
          ${iconButtonTemplate({
            icon: MAGNIFYING_GLASS_ICON,
            label: content.submit,
            size: "compact",
            className: searchSubmit,
            disabled: query.trim().length < MIN_SEARCH_LENGTH || full,
            busy: state.status === "loading",
            testId: "directions-search-submit",
            onClick: () => this.#submit(),
          })}
        </div>
        ${state.status === "empty" ? html`<p class=${hint}>${content.nothingMatched}</p>` : nothing}
        ${state.status === "error" ? this.#failed(state.kind) : nothing}
        ${state.status === "results" && state.results.length > 0 ? this.#places(state.results) : nothing}
      </form>
    </section>`;
  }

  #failed(kind: SearchFailure): TemplateResult {
    const { content } = this;
    return html`<p class=${statusLine}>${iconTemplate({ icon: WARNING_ICON, className: errorIcon })}<span>${content.errors[kind]}</span>${buttonTemplate(
      {
        variant: "quiet",
        label: content.retry,
        onClick: () => {
          this.#search.retry();
          this.#focusInput();
        },
      },
    )}</p>`;
  }

  #places(places: readonly SearchResult[]): TemplateResult {
    return html`<ul
      class=${resultList}
      aria-label=${this.content.placesFound}
      data-testid="directions-search-results"
    >
      ${places.map(
        (place) =>
          html`<li>${buttonTemplate({
            variant: "quiet",
            label: addPlaceLabel(this.messages, place),
            disabled: this.full,
            testId: "directions-search-result",
            onClick: () => this.#choose(place),
          })}</li>`,
      )}
    </ul>`;
  }

  #choose(place: SearchResult): void {
    this.addStop?.(place.center, place.label);
    this.#search.clear();
    this.querySelector<HTMLElement>(`#${CSS.escape(this.headingId)}`)?.focus();
  }

  /** Takes the focus from a button that is about to go to the box, which stays. */
  #focusInput(): void {
    this.querySelector("input")?.focus();
  }

  /** Searches for the text, unless no stop can be added, which is said once, politely. */
  #submit(): void {
    if (this.full) {
      this.announce(announceStopLimit(MAX_DIRECTION_STOPS), {
        priority: "polite",
      });
      return;
    }
    this.#search.submit();
  }

  /**
   * A press on the Search button that cannot act (it is `aria-disabled`, so it
   * still gets the click) says why when the reason is that the stops are full.
   */
  readonly #onRowClick = (event: Event): void => {
    const target = event.target as Element;
    const button = target.closest('[data-testid="directions-search-submit"]');
    if (button?.getAttribute("aria-disabled") === "true" && this.full) {
      this.#submit();
    }
  };

  readonly #onSubmit = (event: Event): void => {
    event.preventDefault();
    this.#submit();
  };

  readonly #onInput = (event: Event): void => {
    this.#search.setQuery((event.target as HTMLInputElement).value);
  };
}

let tag: string | undefined;

/** Defines the element once for this copy of the package, and names it. */
export function definePlaceSearch(): string {
  tag ??= defineUnderFreeName("place-search", PlaceSearchElement);
  return tag;
}
