// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import type {
  Bounds,
  MessageCatalogue,
  SearchProvider,
  SearchResult,
  SuggestionProvider,
} from "@mapcairn/core";
import { html, nothing, type PropertyDeclarations } from "lit";
import type { SearchRequest } from "../../controller/searchRequest";
import {
  CARET_RIGHT_ICON,
  COMMAND_ICON,
  MAGNIFYING_GLASS_ICON,
  X_ICON,
} from "../../lit/icons.generated";
import { defineUnderFreeName, PrivateElement } from "../../lit/PrivateElement";
import { buttonTemplate } from "../../ui/Button/buttonTemplate";
import { iconTemplate } from "../../ui/Icon/iconTemplate";
import { iconButtonTemplate } from "../../ui/IconButton/iconButtonTemplate";
import type { Announce } from "../../ui/LiveRegion";
import { surface } from "../../ui/Surface/Surface.css";
import {
  chevron,
  commandsLeftOutWhenNarrow,
  input as inputClass,
  listbox as listboxClass,
  message,
  option as optionClass,
  optionLabel,
  optionSecondary,
  optionText,
  panel,
  pill,
  root,
} from "./SearchPill.css";
import { listedOptions, nextActiveIndex } from "./searchCombobox";
import { NO_SEARCH_ERROR_WORDS } from "./searchErrorWords";
import type { SearchPillContent } from "./searchPillContent";
import type { SearchPillCommands } from "./searchPillProps";
import {
  createSearchSession,
  MIN_SEARCH_LENGTH,
  type SearchSession,
  type SearchState,
} from "./searchSession";
import {
  createSuggestionsSession,
  type SuggestionsSession,
} from "./suggestionsSession";

let listboxes = 0;

/**
 * Whether the host gave the pill a different Commands button. The chrome hands
 * over a new object on every commit, with the same shortcut and opener, and
 * that must not draw the pill again.
 */
function commandsChanged(
  next: SearchPillCommands | undefined,
  previous: SearchPillCommands | undefined,
): boolean {
  return (
    next?.keyShortcuts !== previous?.keyShortcuts ||
    next?.fallsBackToBar !== previous?.fallsBackToBar ||
    next?.onOpen !== previous?.onOpen
  );
}

/** What the next draw shows, read from the sessions and the element's own state. */
interface View {
  readonly query: string;
  readonly state: SearchState;
  readonly suggestions: readonly SearchResult[];
  /** What the listbox holds: the results, or the suggestions while nothing is submitted. */
  readonly options: readonly SearchResult[];
  /** The active option's index in `options`, or -1. */
  readonly activeIndex: number;
  /** Whether the listbox (or a message under it) is open. */
  readonly expanded: boolean;
}

/**
 * Keeps the pointer from moving focus off the input when it presses a button
 * or an option, so the box keeps its caret and the list stays open. A press in
 * the box itself, or on the text of the panel, is left alone.
 */
function keepFocus(event: MouseEvent): void {
  if (
    event.target instanceof Element &&
    event.target.closest("button, [role='option']") !== null
  ) {
    event.preventDefault();
  }
}

/** Whether `input` has focus in the document or shadow root that holds it. */
function hasFocus(input: HTMLInputElement): boolean {
  const scope = input.getRootNode() as Document | ShadowRoot;
  return scope.activeElement === input;
}

/**
 * The floating search pill, drawn as a private element: a `search` landmark
 * holding a 48 px pill with an ARIA 1.2 combobox, a Clear button and a Search
 * button, and below it the panel with the listbox of options and the text
 * states (searching, nothing found, unavailable with Retry). The input, the
 * listbox and every option are in this one light-DOM tree, so `aria-controls`
 * and `aria-activedescendant` name nodes that resolve in it.
 *
 * It owns the search and the suggestions: it makes a search session and a
 * suggestions session (`searchSession`, `suggestionsSession`) and reads them,
 * with the open list, the active option, whether the box has focus and the
 * label of the last pick, which are its own state. Its parent hands it the
 * words (`searchPillContent`), the two providers, the catalogue and the
 * announcer, which the sessions read as they need them, and callbacks for what
 * a person did: `onSelect` for a picked place, `onFocus` and `onBlur` for the
 * input. Set `onSelect`, the providers, the catalogue and the announcer before
 * the first draw. The catalogue, the announcer and the search provider are
 * plain fields, read when a search or a suggestion needs them, so changing one
 * redraws nothing: a parent that changes the catalogue sets `content` with it.
 *
 * The geocoder searches only on submit (Enter, or the Search button), never as
 * the person types, because the OpenStreetMap Foundation's Nominatim policy
 * forbids client-side autocomplete. When there is a suggestion provider the
 * listbox also holds suggestions for the text as it is typed.
 *
 * Keyboard, following the WAI-ARIA Authoring Practices "list" combobox:
 * - Options never take focus: the input keeps it and `aria-activedescendant`
 *   names the active option.
 * - ArrowDown and ArrowUp move the active option, wrapping at the ends, and
 *   open a closed list that has something to show. They are the only keys that
 *   move between options.
 * - Home and End are left to the browser to move the caret, and clear the
 *   active option.
 * - Enter selects the active option. With none it submits the text, or
 *   reopens the list when it already holds that text's results. A search that
 *   finds exactly one place goes to it with no list, while the box still has
 *   focus.
 * - Escape closes the list, then clears the text, then reaches the page.
 * - Keys pressed during IME composition are left alone.
 *
 * A request from outside (`request`, which the command palette's Search row
 * makes through the controller) is acted on once: the box takes focus, sets its
 * text and submits as Enter would, then reports the request taken.
 */
export class SearchPillElement extends PrivateElement {
  static override properties: PropertyDeclarations = {
    content: { attribute: false },
    suggestionProvider: { attribute: false },
    request: { attribute: false },
    commands: { attribute: false, hasChanged: commandsChanged },
  };

  /** Every word of the pill. */
  declare content: SearchPillContent;
  /** The provider to ask for suggestions as the text is typed, or `undefined` for a host with none. */
  declare suggestionProvider: SuggestionProvider | undefined;
  /** The provider that finds places for a submitted search. */
  declare searchProvider: SearchProvider;
  /** The catalogue that words a coordinate result and tells coordinate text from a name. */
  declare messages: MessageCatalogue;
  /** Speaks a message through the app-wide announcer. */
  declare announce: Announce;

  /** Returns the box to favour results inside, read once as each search starts. */
  getBias: (() => Bounds | undefined) | undefined = undefined;
  /**
   * A request from outside the box to search for some text, which the box acts
   * on once: it takes focus, sets its text and submits, as Enter does.
   */
  declare request: SearchRequest | null;
  /** The Commands button, or `undefined` for a pill that draws none. */
  declare commands: SearchPillCommands | undefined;
  /** Called with the id of a request the box has taken. */
  onRequestTaken: ((id: number) => void) | undefined = undefined;
  /** Called with the place a person picked, or that a search found alone. */
  declare onSelect: (result: SearchResult) => void;
  /** Called with the picked result when the text it filled in is cleared, by Clear or Escape. */
  onClear: ((result: SearchResult) => void) | undefined = undefined;
  /** Called when the input gains focus. */
  onFocus: (() => void) | undefined = undefined;
  /** Called when the input loses focus, even to a button of the pill. */
  onBlur: (() => void) | undefined = undefined;

  /** Whether the device says it is online, read when a search gets no answer. Undefined is online. */
  online: boolean | undefined = undefined;

  readonly #search: SearchSession = createSearchSession({
    provider: () => this.searchProvider,
    announce: () => this.announce,
    messages: () => this.messages,
    getBias: () => this.getBias?.(),
    onPick: () => (result) => this.#takeIfFocused(result),
    isOffline: () => this.online === false,
  });
  readonly #suggestions: SuggestionsSession = createSuggestionsSession({
    announce: () => this.announce,
    messages: () => this.messages,
  });
  /** Named by the element's own tag, which is free of every other copy's. */
  readonly #listboxId = `${this.localName}-listbox-${++listboxes}`;

  #stopListening: readonly (() => void)[] = [];
  #listOpen = false;
  #focused = false;
  /** The result a pick filled in, until the text changes. */
  #picked: SearchResult | null = null;
  /** The id of the last request acted on, so each is acted on once. */
  #lastRequestId = 0;
  /** Whether the box has drawn before, so a request found at the first draw is known to be old. */
  #hasDrawn = false;
  /** The active option belongs to one list of options; a new list resets it. */
  #active: {
    readonly options: readonly SearchResult[];
    readonly index: number;
  } | null = null;

  constructor() {
    super();
    this.content = {
      landmarkName: "",
      places: "",
      clear: "",
      submit: "",
      suggestions: "",
      results: "",
      searching: "",
      nothingMatched: "",
      errors: NO_SEARCH_ERROR_WORDS,
      retry: "",
      commands: "",
    };
    this.suggestionProvider = undefined;
    this.request = null;
    this.commands = undefined;
  }

  /** The text box, once the pill has drawn it, else null. */
  get input(): HTMLInputElement | null {
    return this.querySelector<HTMLInputElement>("input");
  }

  override connectedCallback(): void {
    super.connectedCallback();
    const redraw = () => this.requestUpdate();
    this.#stopListening = [
      this.#search.subscribe(redraw),
      this.#suggestions.subscribe(redraw),
    ];
    this.requestUpdate();
  }

  /**
   * Stops what is in flight and forgets the focus and the open list. A search
   * that was under way is dropped with its text kept, so the pill is not left
   * busy, asking for suggestions or showing a list when it is put back: it
   * has no focus then, and a focus event brings the list back.
   */
  override disconnectedCallback(): void {
    super.disconnectedCallback();
    for (const stop of this.#stopListening) {
      stop();
    }
    this.#stopListening = [];
    this.#focused = false;
    this.#listOpen = false;
    this.#active = null;
    this.#search.settle(this.#search.getSnapshot().query);
    this.#suggestions.dispose();
  }

  protected override willUpdate(): void {
    const { query, state } = this.#search.getSnapshot();
    this.#suggestions.update({
      query,
      enabled:
        this.#focused &&
        state.status === "idle" &&
        query !== this.#picked?.label,
      provider: this.suggestionProvider,
    });
  }

  protected override updated(): void {
    const { request } = this;
    const waiting = !this.#hasDrawn;
    this.#hasDrawn = true;
    if (request === null || request.id === this.#lastRequestId) {
      return;
    }
    this.#lastRequestId = request.id;
    if (waiting) {
      // Asked of a box that was not in the page: nobody is waiting for it now.
      this.onRequestTaken?.(request.id);
      return;
    }
    // After this update: taking focus and submitting draw the pill again.
    void this.updateComplete.then(() => this.#follow(request));
  }

  protected override render(): unknown {
    const { content } = this;
    const { query, state, options, activeIndex, expanded } = this.#view();
    const optionId = (index: number) => `${this.#listboxId}-option-${index}`;
    return html`<div
      role="search"
      aria-label=${content.landmarkName}
      class=${root}
      data-chrome="search-pill"
      data-testid="search-pill"
      @mousedown=${keepFocus}
      @focusout=${this.#onFocusOut}
    >
      <div class=${`${surface({ variant: "floating", radius: "pill" })} ${pill}`}>
        <input
          class=${inputClass}
          type="text"
          role="combobox"
          aria-label=${content.places}
          aria-autocomplete="list"
          aria-expanded=${String(expanded)}
          aria-controls=${this.#listboxId}
          aria-activedescendant=${activeIndex >= 0 ? optionId(activeIndex) : nothing}
          autocomplete="off"
          autocapitalize="off"
          spellcheck="false"
          enterkeyhint="search"
          placeholder=${content.places}
          .value=${query}
          data-testid="location-search-input"
          @input=${this.#onInput}
          @keydown=${this.#onKeyDown}
          @focus=${this.#onFocus}
          @blur=${this.#onBlur}
        />
        ${
          query === ""
            ? nothing
            : iconButtonTemplate({
                label: content.clear,
                icon: X_ICON,
                testId: "location-search-clear",
                onClick: () => this.#clear(),
              })
        }
        ${this.#commandsButton()}
        ${iconButtonTemplate({
          label: content.submit,
          icon: MAGNIFYING_GLASS_ICON,
          disabled: query.trim().length < MIN_SEARCH_LENGTH,
          busy: state.status === "loading",
          testId: "location-search-submit",
          onClick: () => this.#submitFromButton(),
        })}
      </div>
      <div
        class=${`${surface({ variant: "floating", radius: "control" })} ${panel}`}
        ?hidden=${!expanded}
        data-chrome="search-results"
        data-testid="location-search-panel"
      >
        <div
          id=${this.#listboxId}
          role="listbox"
          aria-label=${state.status === "idle" ? content.suggestions : content.results}
          class=${listboxClass}
          data-testid="location-search-results"
        >${options.map((result, index) => this.#optionTemplate(result, optionId(index), index === activeIndex))}</div>
        ${state.status === "loading" ? html`<div class=${message}>${content.searching}</div>` : nothing}
        ${state.status === "empty" ? html`<div class=${message}>${content.nothingMatched}</div>` : nothing}
        ${
          state.status === "error"
            ? html`<div class=${message}>
                <span>${content.errors[state.kind]}</span>
                ${buttonTemplate({
                  variant: "quiet",
                  label: content.retry,
                  testId: "location-search-retry",
                  onClick: () => this.#retry(),
                })}
              </div>`
            : nothing
        }
      </div>
    </div>`;
  }

  /**
   * The Commands button. It takes focus before it opens the palette, which
   * gives focus back to whatever was focused when it opened.
   */
  #commandsButton(): unknown {
    const { commands, content } = this;
    if (commands === undefined) {
      return nothing;
    }
    return iconButtonTemplate({
      label: content.commands,
      icon: COMMAND_ICON,
      hasPopup: "dialog",
      keyShortcuts: commands.keyShortcuts,
      testId: "location-search-commands",
      className: commands.fallsBackToBar
        ? commandsLeftOutWhenNarrow
        : undefined,
      onClick: (event) => {
        (event.currentTarget as HTMLElement).focus();
        commands.onOpen();
      },
    });
  }

  #optionTemplate(result: SearchResult, id: string, active: boolean): unknown {
    return html`<div
      id=${id}
      role="option"
      aria-selected=${String(active)}
      class=${optionClass}
      data-testid="location-search-option"
      @click=${() => this.#select(result)}
    ><span class=${optionText}><span class=${optionLabel}><bdi>${result.label}</bdi></span>${
      result.secondaryLabel
        ? html`<span class=${optionSecondary}><bdi>${result.secondaryLabel}</bdi></span>`
        : nothing
    }</span>${
      active
        ? iconTemplate({
            icon: CARET_RIGHT_ICON,
            mirrorInRtl: true,
            className: chevron,
          })
        : nothing
    }</div>`;
  }

  #view(): View {
    const { query, state } = this.#search.getSnapshot();
    const { suggestions } = this.#suggestions.getSnapshot();
    const options = listedOptions(state, suggestions);
    const active = this.#active;
    const activeIndex =
      active !== null &&
      active.options === options &&
      active.index < options.length
        ? active.index
        : -1;
    const expanded =
      this.#listOpen && (state.status !== "idle" || suggestions.length > 0);
    return { query, state, suggestions, options, activeIndex, expanded };
  }

  /** The box shows the result's label, the list is shut, and the host goes to the place. */
  #take(result: SearchResult): void {
    this.#picked = result;
    this.#listOpen = false;
    this.#active = null;
    this.onSelect(result);
    this.requestUpdate();
  }

  /**
   * Goes to the only result of a search, but only while the box still has
   * focus: a person who has moved on to another control is not pulled back by
   * an answer that arrives late, and sees the list instead.
   */
  #takeIfFocused(result: SearchResult): boolean {
    const { input } = this;
    if (input === null || !hasFocus(input)) {
      return false;
    }
    this.#take(result);
    return true;
  }

  #select(result: SearchResult): void {
    this.#search.settle(result.label);
    this.#take(result);
  }

  /**
   * Searches for the text, or shows the outcome already found for it. The list
   * is opened before the search starts, so one that is answered at once and
   * goes straight to its place (a coordinate pair) leaves it shut.
   */
  #submit(): void {
    this.#listOpen = true;
    this.#active = null;
    this.#search.submit();
    this.requestUpdate();
  }

  /**
   * Does what a request from outside asks, in the order Enter in the box
   * would: focus first, because a search that finds one place goes straight
   * to it only while the box has focus, then the text, then the search, and
   * last tells the holder it was taken. A request that finds the box out of the
   * page, or arrives with its first draw, is dropped unsearched and reported
   * taken, so a text typed long ago is never searched when the box returns. The suggestions are not asked for this
   * text: the search is under way before the box draws again.
   */
  #follow({ id, text }: SearchRequest): void {
    if (!this.isConnected) {
      this.onRequestTaken?.(id);
      return;
    }
    this.input?.focus();
    this.#search.setQuery(text);
    this.#picked = null;
    this.#active = null;
    this.#submit();
    this.onRequestTaken?.(id);
  }

  #submitFromButton(): void {
    this.#submit();
    this.input?.focus();
  }

  #retry(): void {
    this.#search.retry();
    this.input?.focus();
  }

  /** Empties the box, and tells the host when what it held was a picked place. */
  #empty(): void {
    const picked = this.#picked;
    this.#search.clear();
    this.#picked = null;
    if (picked !== null) {
      this.onClear?.(picked);
    }
  }

  #clear(): void {
    this.#empty();
    this.#listOpen = false;
    this.#active = null;
    this.requestUpdate();
    this.input?.focus();
  }

  readonly #onInput = (event: Event): void => {
    this.#search.setQuery((event.target as HTMLInputElement).value);
    this.#picked = null;
    this.#focused = true;
    this.#listOpen = true;
    this.#active = null;
    this.requestUpdate();
  };

  readonly #onFocus = (): void => {
    this.#focused = true;
    this.#listOpen = true;
    this.requestUpdate();
    this.onFocus?.();
  };

  /** Reports the input's own blur, which also happens when focus moves to a button of the pill. */
  readonly #onBlur = (): void => {
    this.onBlur?.();
  };

  /** Closes the list when focus leaves the whole search, not when it moves between its own controls. */
  readonly #onFocusOut = (event: FocusEvent): void => {
    const search = event.currentTarget as HTMLElement;
    if (search.contains(event.relatedTarget as Node | null)) {
      return;
    }
    this.#focused = false;
    this.#listOpen = false;
    this.#active = null;
    this.requestUpdate();
  };

  readonly #onKeyDown = (event: KeyboardEvent): void => {
    if (event.isComposing) {
      return;
    }
    switch (event.key) {
      case "ArrowDown":
        this.#onArrow(event, "ArrowDown");
        return;
      case "ArrowUp":
        this.#onArrow(event, "ArrowUp");
        return;
      case "Home":
      case "End":
        this.#active = null;
        this.requestUpdate();
        return;
      case "Enter":
        this.#onEnter(event);
        return;
      case "Escape":
        this.#onEscape(event);
        return;
      default:
    }
  };

  #onArrow(event: KeyboardEvent, key: "ArrowDown" | "ArrowUp"): void {
    const { state, suggestions, options, activeIndex, expanded } = this.#view();
    if (state.status === "idle" && suggestions.length === 0) {
      return;
    }
    event.preventDefault();
    this.#listOpen = true;
    if (options.length > 0) {
      const from = expanded ? activeIndex : -1;
      this.#active = {
        options,
        index: nextActiveIndex(key, from, options.length),
      };
    }
    this.requestUpdate();
  }

  #onEnter(event: KeyboardEvent): void {
    event.preventDefault();
    const { options, activeIndex, expanded } = this.#view();
    const result = expanded ? options[activeIndex] : undefined;
    if (result) {
      this.#select(result);
      return;
    }
    this.#submit();
  }

  /** Closes the list; with it already closed, clears the text; then lets Escape reach the page. */
  #onEscape(event: KeyboardEvent): void {
    const { query, expanded } = this.#view();
    if (expanded) {
      event.preventDefault();
      event.stopPropagation();
      this.#listOpen = false;
      this.#active = null;
      this.requestUpdate();
      return;
    }
    if (query !== "") {
      event.preventDefault();
      event.stopPropagation();
      this.#empty();
    }
  }
}

let tag: string | undefined;

/** Defines the element once for this copy of the package, and names it. */
export function defineSearchPill(): string {
  tag ??= defineUnderFreeName("search", SearchPillElement);
  return tag;
}
