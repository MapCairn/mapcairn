// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import {
  type MessageCatalogue,
  type PaletteCommand,
  resolveText,
} from "@mapcairn/core";
import { html, nothing, type PropertyDeclarations } from "lit";
import { refreshScrollEdges, watchScrollEdges } from "../chrome/scrollEdges";
import { heldWhile } from "../lit/heldWhile";
import { X_ICON } from "../lit/icons.generated";
import { defineUnderFreeName, PrivateElement } from "../lit/PrivateElement";
import { iconButtonTemplate } from "../ui/IconButton/iconButtonTemplate";
import { createLiveAnnouncer } from "../ui/LiveRegion/liveAnnouncer";
import {
  createLiveRegions,
  type LiveRegions,
} from "../ui/LiveRegion/liveRegions";
import { surface } from "../ui/Surface/Surface.css";
import {
  backdrop,
  closeButton,
  detail,
  dialog as dialogClass,
  field as fieldClass,
  footer as footerClass,
  group as groupClass,
  groupTitle,
  listbox as listboxClass,
  listMoreCue,
  message,
  option as optionClass,
  optionText,
  panel,
  reason as reasonClass,
  title as titleClass,
} from "./Palette.css";
import { type PaletteContent, paletteCountText } from "./paletteContent";
import {
  activeIdAfter,
  type PaletteGroupView,
  pageActiveId,
  paletteGroupsOf,
  rowIdsOf,
  stepActiveId,
} from "./paletteRows";
import { SEARCH_ROW_ID, type SearchRow, searchRowOf } from "./paletteSearch";

/** How long the query must stay as it is before the count of rows is announced. */
export const PALETTE_ANNOUNCE_DELAY_MS = 500;

/** How many rows Page Up and Page Down move the active row by. */
export const PALETTE_PAGE_ROWS = 6;

/** The key code a browser reports for a key that an input method is handling. */
const COMPOSITION_KEY_CODE = 229;

let palettes = 0;

/** What the next draw shows, read from the registry and the element's own state. */
interface View {
  readonly groups: readonly PaletteGroupView[];
  /** The ids of every row, in display order. */
  readonly ids: readonly string[];
  /** The active row's id, or undefined with no rows. */
  readonly activeId: string | undefined;
}

/** A command a person chose, which runs once the dialog has closed. */
interface Pending {
  readonly command: PaletteCommand;
  /** The text in the field when it was chosen, which a failure puts back. */
  readonly query: string;
}

/** The control that has focus now, or undefined when nothing but the page does. */
function focusedControl(doc: Document): HTMLElement | undefined {
  const active = doc.activeElement;
  return active instanceof HTMLElement && active !== doc.body
    ? active
    : undefined;
}

/**
 * Keeps the pointer from moving focus off the field when it presses a row, so
 * the caret stays and the list stays as it is.
 */
function keepFocus(event: MouseEvent): void {
  if (
    event.target instanceof Element &&
    event.target.closest("[role='option']") !== null
  ) {
    event.preventDefault();
  }
}

/**
 * The command palette: a native `<dialog>` opened as a modal, a direct child of
 * the map element and outside every chrome slot. It is a transparent box over
 * the viewport that holds a scrim and the panel, which has a heading, a text
 * field, a list of commands in groups and a Close button.
 *
 * The field is an ARIA combobox and the list its listbox, with the groups as
 * `role="group"`. Options never take focus: the field keeps it and
 * `aria-activedescendant` names the active option, which is kept by command id
 * so rows that arrive later never move it. The element reads its commands
 * from `readCommands` each time it opens, again as the map draws, and just
 * before it runs one. It sends nothing and matches on the device.
 *
 * Keyboard: ArrowUp and ArrowDown move the active row, wrapping; PageUp and
 * PageDown move by {@link PALETTE_PAGE_ROWS}; Home and End move the caret as in
 * any field; Enter runs the active row; Escape closes the palette and nothing
 * beneath it (it stops the key and closes the dialog itself). Tab stays in the
 * dialog, because the page behind a modal dialog is inert. Keys pressed while
 * an input method is composing are left to it.
 *
 * Choosing a command closes the dialog, returns focus to where it was (or to
 * the map when that control has gone), and then runs the command, so a command
 * that opens a surface leaves focus on that surface. A command that throws or
 * rejects opens the dialog again with the query kept and a message. A row that
 * cannot run is `aria-disabled`, shows its reason, and says it when chosen.
 *
 * The count of rows is said once the query has settled, in the dialog's own
 * live regions (`createLiveRegions`): the rest of the page is inert while the dialog is
 * open, and an inert live region is not spoken.
 */
export class PaletteElement extends PrivateElement {
  static override properties: PropertyDeclarations = {
    content: { attribute: false },
    messages: { attribute: false },
  };

  /** Every fixed word of the dialog. */
  declare content: PaletteContent;
  /** The catalogue the rows and the count are worded with. */
  declare messages: MessageCatalogue;
  /** Reads the enabled commands, in display order, as the registry resolves them. */
  readCommands: () => readonly PaletteCommand[] = () => [];
  /** Puts focus on the map, for when the control the dialog was opened from has gone. */
  focusMap: () => void = () => {};
  /**
   * Hands text to the search box, which searches for it. Without it the dialog
   * has no Search row. The dialog calls it only when the row is chosen, so
   * typing sends nothing.
   */
  searchFor: ((text: string) => void) | undefined = undefined;

  /**
   * Holds the map's own announcer while the dialog is open, because the page
   * behind a modal is inert: a polite message waits for the close, and the
   * function it is given says an urgent one in the dialog's own assertive
   * region. Returns how to release the hold.
   */
  holdAnnouncer: (urgent: (message: string) => void) => () => void =
    () => () => {};

  readonly #id = `${this.localName}-${++palettes}`;
  #shown = false;
  #query = "";
  #activeId: string | undefined = undefined;
  /** The view a key press read to move the active row, for the draw that follows it. */
  #moved: View | undefined = undefined;
  #failed = false;
  /**
   * Speaks for the dialog. The page behind a modal dialog is inert and an
   * inert live region is not spoken, so the dialog draws its own regions
   * (`createLiveRegions`) inside itself, from an announcer of its own.
   */
  #announcer = createLiveAnnouncer();
  #regions: LiveRegions | undefined = undefined;
  #releaseAnnouncer: (() => void) | undefined = undefined;
  #opener: HTMLElement | undefined = undefined;
  /** Whether the dialog is yet to give focus back, which it does once for each opening. */
  #focusDue = false;
  /** How many times the dialog has been shown, so a close can tell that it was shown again. */
  #openings = 0;
  #pending: Pending | undefined = undefined;
  #composing = false;
  /** The row last scrolled into view, so a row is scrolled to when it becomes active and not on every draw. */
  #scrolledId: string | undefined = undefined;
  /** The id of the command whose row the last draw made active. */
  #drawnActiveId: string | undefined = undefined;
  #announceTimer: ReturnType<typeof setTimeout> | undefined = undefined;
  readonly #listWatch = heldWhile();

  /** Whether the dialog is showing, which is false from the moment it hides. */
  get isOpen(): boolean {
    return this.#dialog?.open === true;
  }

  override connectedCallback(): void {
    super.connectedCallback();
    this.ownerDocument.addEventListener("fullscreenchange", this.#onFullscreen);
  }

  /** Forgets the open state: a dialog that leaves the page is closed by it, with no `close` event. */
  override disconnectedCallback(): void {
    super.disconnectedCallback();
    this.ownerDocument.removeEventListener(
      "fullscreenchange",
      this.#onFullscreen,
    );
    this.#stopAnnouncing();
    this.#releaseHeldAnnouncer();
    this.#listWatch.stop();
    this.#regions?.destroy();
    this.#regions = undefined;
    this.#shown = false;
    this.#pending = undefined;
    this.#opener = undefined;
    this.#query = "";
    this.#failed = false;
    // The page has already taken the dialog out of the top layer, and with no
    // `close` event, so the attribute is cleared for `isOpen` and the next `open`.
    this.#dialog?.removeAttribute("open");
  }

  /**
   * Shows the dialog as a modal with focus in the field. Does nothing while it
   * is open or has not drawn. The caller (the mount, which is not Lit) draws
   * the element first with `flush`.
   */
  open(): void {
    const dialog = this.#dialog;
    if (dialog === null || dialog.open) {
      return;
    }
    // Closed a moment ago and its close event is yet to come: start afresh.
    this.#forgetOpening();
    this.#opener = focusedControl(this.ownerDocument);
    this.#focusDue = true;
    this.#show();
  }

  /** Closes the dialog and puts focus back. Does nothing while it is closed. */
  close(): void {
    if (this.#dialog?.open !== true) {
      return;
    }
    const opening = this.#openings;
    this.#dialog.close();
    // At once, not in the `close` event a task later, which would undo a focus
    // change made in between. Where the event came at once and a failed command
    // opened the dialog again, that opening has the focus.
    if (this.#openings === opening) {
      // The announcer is released now too: an urgent message sent before the
      // `close` event would go into a dialog that is already hidden.
      try {
        this.#releaseHeldAnnouncer();
      } finally {
        this.#restoreFocus();
      }
    }
  }

  /** Draws again with what the registry says now, as when a layer has loaded. */
  refresh(): void {
    if (this.#shown) {
      this.#redraw();
    }
  }

  protected override render(): unknown {
    const { content } = this;
    const { groups, ids, activeId } = this.#takeView();
    this.#drawnActiveId = activeId;
    const rowNumbers = new Map(ids.map((id, index) => [id, index]));
    const labelId = `${this.#id}-title`;
    const listboxId = `${this.#id}-listbox`;
    const optionId = (id: string) => `${this.#id}-option-${rowNumbers.get(id)}`;
    return html`<dialog
      class=${dialogClass}
      aria-labelledby=${labelId}
      data-testid="palette"
      @close=${this.#onClose}
      @keydown=${this.#onKeyDown}
    >
      <div
        class=${backdrop}
        data-testid="palette-backdrop"
        @click=${() => this.close()}
      ></div>
      <div
        class=${`${surface({ variant: "floating", radius: "control" })} ${panel}`}
        @mousedown=${keepFocus}
      >
        <h2 id=${labelId} class=${titleClass}>${content.title}</h2>
        <input
          class=${fieldClass}
          type="text"
          role="combobox"
          aria-label=${content.inputLabel}
          aria-autocomplete="list"
          aria-expanded=${String(ids.length > 0)}
          aria-controls=${listboxId}
          aria-activedescendant=${activeId === undefined ? nothing : optionId(activeId)}
          autocomplete="off"
          autocapitalize="off"
          spellcheck="false"
          enterkeyhint="go"
          placeholder=${content.inputLabel}
          .value=${this.#query}
          data-testid="palette-input"
          @input=${this.#onInput}
          @compositionstart=${() => {
            this.#composing = true;
          }}
          @compositionend=${() => {
            this.#composing = false;
          }}
        />
        <p class=${message} ?hidden=${!this.#failed} data-testid="palette-failed">${content.runFailed}</p>
        ${
          this.#failed ||
          !this.#shown ||
          ids.length > 0 ||
          this.#query.trim() === ""
            ? nothing
            : html`<p class=${message} data-testid="palette-empty">${content.noResults}</p>`
        }
        <div
          id=${listboxId}
          role="listbox"
          tabindex="-1"
          aria-label=${content.inputLabel}
          class=${listboxClass}
          data-testid="palette-list"
        >${groups.map((view, index) => this.#groupTemplate(view, index, activeId, optionId))}</div>
        <span class=${listMoreCue} data-testid="palette-more" aria-hidden="true"></span>
        ${iconButtonTemplate({
          label: content.close,
          icon: X_ICON,
          size: "compact",
          className: closeButton,
          testId: "palette-close",
          onClick: () => this.close(),
        })}
        ${
          content.footer === undefined
            ? nothing
            : html`<p class=${footerClass} data-testid="palette-footer">${content.footer}</p>`
        }
        <div data-palette-live></div>
      </div>
    </dialog>`;
  }

  protected override updated(): void {
    this.#drawRegions();
    this.#watchList();
    const active = this.querySelector('[role="option"][aria-selected="true"]');
    if (active === null || this.#drawnActiveId === this.#scrolledId) {
      return;
    }
    this.#scrolledId = this.#drawnActiveId;
    active.scrollIntoView({ block: "nearest" });
  }

  /** Keeps `data-scroll-more` on the list current, so its cue shows while there are more rows below. */
  #watchList(): void {
    const list = this.querySelector<HTMLElement>(
      '[data-testid="palette-list"]',
    );
    if (list === null) {
      this.#listWatch.stop();
      return;
    }
    this.#listWatch.sync(list, () => watchScrollEdges(list));
    refreshScrollEdges(list);
  }

  #groupTemplate(
    view: PaletteGroupView,
    index: number,
    activeId: string | undefined,
    optionId: (id: string) => string,
  ): unknown {
    const headingId = `${this.#id}-group-${index}`;
    return html`<div role="group" aria-labelledby=${headingId} class=${groupClass}>
      <div id=${headingId} class=${groupTitle}><bdi>${view.title}</bdi></div>
      ${view.rows.map((row) => {
        const disabled = row.reason !== undefined;
        return html`<div
          id=${optionId(row.id)}
          role="option"
          aria-selected=${String(row.id === activeId)}
          aria-disabled=${disabled ? "true" : nothing}
          class=${optionClass}
          data-testid="palette-option"
          @click=${() => this.#runRow(row.id)}
        ><span class=${optionText}><span><bdi>${row.title}</bdi></span>${
          disabled
            ? html`<span class=${reasonClass}>${row.reason}</span>`
            : nothing
        }</span>${
          row.detail === undefined || disabled
            ? nothing
            : html`<span class=${detail}><bdi>${row.detail}</bdi></span>`
        }</div>`;
      })}
    </div>`;
  }

  get #dialog(): HTMLDialogElement | null {
    return this.querySelector("dialog");
  }

  get #field(): HTMLInputElement | null {
    return this.querySelector("input");
  }

  /**
   * The view the next draw shows. A key that moved the active row has just
   * read the registry to find the row, and the draw it asks for uses that
   * reading, so a key press reads the registry once.
   */
  #takeView(): View {
    const view = this.#moved ?? this.#view();
    this.#moved = undefined;
    return view;
  }

  /** Draws again from a fresh reading of the registry. */
  #redraw(): void {
    this.#moved = undefined;
    this.requestUpdate();
  }

  #view(): View {
    const groups = this.#shown
      ? paletteGroupsOf(
          this.readCommands(),
          this.messages,
          this.#query,
          this.#searchRow(),
        )
      : [];
    return {
      groups,
      ids: rowIdsOf(groups),
      activeId: activeIdAfter(this.#activeId, groups),
    };
  }

  /** The row that hands the field's text to the search box, if there is one for it. */
  #searchRow(): SearchRow | undefined {
    return searchRowOf(this.#query, this.messages, this.searchFor);
  }

  /** The command a row stands for now: a registered one, or the Search row. */
  #commandOf(id: string): PaletteCommand | undefined {
    return id === SEARCH_ROW_ID
      ? this.#searchRow()?.command
      : this.readCommands().find((entry) => entry.id === id);
  }

  /** Shows the modal with focus in the field, and the list drawn. */
  #show(): void {
    this.#shown = true;
    this.#openings += 1;
    this.#dialog?.showModal();
    // After the modal is up: a `showModal` that throws gets no `close` event to release a hold.
    this.#releaseAnnouncer ??= this.holdAnnouncer((text) =>
      this.#announcer.announce(text, { priority: "assertive" }),
    );
    this.#field?.focus();
    this.#redraw();
  }

  /** Draws the dialog's live regions once, in the node the template leaves for them. */
  #drawRegions(): void {
    const host = this.querySelector<HTMLElement>("[data-palette-live]");
    if (host !== null && this.#regions === undefined) {
      this.#regions = createLiveRegions(this.#announcer, host);
    }
  }

  /** Says `text` politely in the dialog, instead of a count that is waiting. */
  #say(text: string): void {
    this.#stopAnnouncing();
    this.#announcer.announce(text);
  }

  /** Says what the query found once it has stayed as it is for the delay; it says nothing for an opening, before anything is typed. */
  #scheduleCount(): void {
    this.#stopAnnouncing();
    this.#announceTimer = setTimeout(() => {
      this.#announceTimer = undefined;
      const { ids } = this.#view();
      const commands = ids.filter((id) => id !== SEARCH_ROW_ID).length;
      this.#announcer.announce(
        commands === 0 && ids.length > 0
          ? this.messages.t("palette.onlySearch", {})
          : paletteCountText(this.messages, commands),
      );
    }, PALETTE_ANNOUNCE_DELAY_MS);
  }

  /**
   * Starts the next opening with empty regions and an announcer that has said
   * nothing, so a count is never dropped as a repeat of the last opening's and
   * no old text is left in a region.
   */
  #resetAnnouncing(): void {
    this.#announcer.dispose();
    this.#regions?.destroy();
    this.#regions = undefined;
    this.#announcer = createLiveAnnouncer();
  }

  /** Drops the count that is waiting for the query to settle. */
  #stopAnnouncing(): void {
    clearTimeout(this.#announceTimer);
    this.#announceTimer = undefined;
  }

  /**
   * Runs the row, if it is still there and can run. The registry is read
   * again: a command that has gone says "No results", and one that cannot run
   * now says why, and neither runs. Otherwise the dialog closes, and the
   * command runs after its `close` event.
   */
  #runRow(id: string): void {
    const command = this.#commandOf(id);
    if (command === undefined) {
      this.#say(this.content.noResults);
      this.#redraw();
      return;
    }
    const unavailable = command.unavailableReason?.();
    if (unavailable !== undefined) {
      this.#say(resolveText(this.messages, unavailable));
      this.#redraw();
      return;
    }
    this.#pending = { command, query: this.#query };
    this.close();
  }

  async #execute({ command, query }: Pending): Promise<void> {
    try {
      await command.run();
    } catch (error) {
      console.error(error);
      this.#reopen(query);
    }
  }

  /** Opens the dialog again after a command failed, with the query it had and a message. */
  #reopen(query: string): void {
    if (!this.isConnected || this.#dialog === null) {
      return;
    }
    this.#opener = focusedControl(this.ownerDocument);
    this.#focusDue = true;
    this.#query = query;
    this.#failed = true;
    this.#activeId = undefined;
    this.#show();
    // The regions are drawn by this update. Text that is in a region when it
    // is inserted is not read out, so the message follows as a change to it.
    void this.updateComplete.then(() => {
      if (this.#shown) {
        this.#say(this.content.runFailed);
      }
    });
  }

  /** Puts focus back where the dialog was opened from, else on the map. */
  #restoreFocus(): void {
    if (!this.#focusDue) {
      return;
    }
    this.#focusDue = false;
    const opener = this.#opener;
    this.#opener = undefined;
    opener?.focus();
    if (opener === undefined || this.ownerDocument.activeElement !== opener) {
      this.focusMap();
    }
  }

  /** Lets the map's announcer speak again, with what it held while the dialog was open. */
  #releaseHeldAnnouncer(): void {
    const release = this.#releaseAnnouncer;
    this.#releaseAnnouncer = undefined;
    release?.();
  }

  /** Forgets what the last opening held, so the next starts empty. */
  #forgetOpening(): void {
    this.#stopAnnouncing();
    try {
      this.#releaseHeldAnnouncer();
    } finally {
      this.#shown = false;
      this.#query = "";
      this.#activeId = undefined;
      this.#scrolledId = undefined;
      this.#failed = false;
      this.#resetAnnouncing();
    }
  }

  /**
   * The dialog's `close` event comes a task after the dialog hides. If the
   * palette has opened again by then, the event belongs to the opening before
   * it, so it only runs the command that opening chose.
   */
  readonly #onClose = (): void => {
    const pending = this.#pending;
    this.#pending = undefined;
    if (this.#dialog?.open !== true) {
      this.#forgetOpening();
      this.#restoreFocus();
      this.#redraw();
    }
    if (pending !== undefined) {
      void this.#execute(pending);
    }
  };

  readonly #onFullscreen = (): void => {
    if (this.#shown && this.ownerDocument.fullscreenElement) {
      this.close();
    }
  };

  readonly #onInput = (event: Event): void => {
    this.#query = (event.target as HTMLInputElement).value;
    this.#activeId = undefined;
    this.#failed = false;
    this.#scheduleCount();
    this.#redraw();
  };

  /** Whether an input method is handling the key. Safari ends a composition with a key whose `isComposing` is already false. */
  #isComposing(event: KeyboardEvent): boolean {
    return (
      this.#composing ||
      event.isComposing ||
      event.keyCode === COMPOSITION_KEY_CODE
    );
  }

  readonly #onKeyDown = (event: KeyboardEvent): void => {
    if (this.#isComposing(event)) {
      return;
    }
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      this.close();
      return;
    }
    if (event.target !== this.#field) {
      return;
    }
    switch (event.key) {
      case "ArrowDown":
        this.#moveActive(event, (view) =>
          stepActiveId(view.activeId, view.ids, 1),
        );
        return;
      case "ArrowUp":
        this.#moveActive(event, (view) =>
          stepActiveId(view.activeId, view.ids, -1),
        );
        return;
      case "PageDown":
        this.#moveActive(event, (view) =>
          pageActiveId(view.activeId, view.ids, PALETTE_PAGE_ROWS),
        );
        return;
      case "PageUp":
        this.#moveActive(event, (view) =>
          pageActiveId(view.activeId, view.ids, -PALETTE_PAGE_ROWS),
        );
        return;
      case "Enter":
        event.preventDefault();
        this.#runActive();
        return;
      default:
    }
  };

  #moveActive(
    event: KeyboardEvent,
    next: (view: View) => string | undefined,
  ): void {
    event.preventDefault();
    // `#moved` lives until the next render; any other redraw clears it (`#redraw`).
    const view = this.#view();
    this.#activeId = next(view);
    this.#moved = { ...view, activeId: this.#activeId };
    this.requestUpdate();
  }

  #runActive(): void {
    const { activeId } = this.#view();
    if (activeId !== undefined) {
      this.#runRow(activeId);
    }
  }
}

let tag: string | undefined;

/** Defines the element once for this copy of the package, and names it. */
export function definePalette(): string {
  tag ??= defineUnderFreeName("palette", PaletteElement);
  return tag;
}
