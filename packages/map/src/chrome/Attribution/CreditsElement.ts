// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import type { AttributionEntry, ViewState } from "@mapcairn/core";
import { html, nothing, type PropertyDeclarations } from "lit";
import { repeat } from "lit/directives/repeat.js";
import { isMapHost } from "../../host/pointerTargets";
import { heldWhile } from "../../lit/heldWhile";
import { INFO_ICON } from "../../lit/icons.generated";
import { defineUnderFreeName, PrivateElement } from "../../lit/PrivateElement";
import { iconButtonTemplate } from "../../ui/IconButton/iconButtonTemplate";
import { isHostLink, isWebAddress } from "../../ui/linkAddress";
import { moreCueSticky } from "../moreCue.css";
import { refreshScrollEdges, watchScrollEdges } from "../scrollEdges";
import * as styles from "./Attribution.css";
import type { AttributionAboutLink, CreditsContent } from "./creditsContent";
import {
  type CreditsInputs,
  type CreditsState,
  createCreditsSession,
} from "./creditsSession";
import {
  settleAfterAFrame,
  watchReadoutClear,
  watchRoom,
  wouldScroll,
} from "./popoverWatch";

/**
 * Where the credits popover sits: straight above the bottom row, or, when the
 * list would have to scroll there, beside the end stack where there is more
 * height (a short landscape phone).
 */
type Placement = "above" | "beside";

const NO_ZOOMS: CreditsInputs["onUserZoom"] = () => () => {};

/** One credit: a link when it has a web address, and plain text when not. */
function creditLine({ text, href }: AttributionEntry): unknown {
  return html`<li>${
    href !== undefined && isWebAddress(href)
      ? html`<a href=${href} rel="noopener" class=${styles.link}>${text}</a>`
      : text
  }</li>`;
}

/** The host's About line, if its address is a path of the host's or a web address. */
function aboutLine(about: AttributionAboutLink | null): unknown {
  if (about !== null && isHostLink(about.href)) {
    return html`<li class=${styles.about}><a href=${about.href} class=${styles.link}>${about.label}</a></li>`;
  }
  return nothing;
}

/**
 * The map credits, drawn as a private element: the "Map credits" button and the
 * popover it controls, a labelled `section` of credit links.
 *
 * It holds no copy and looks nothing up: its parent hands it the words and
 * links (`creditsContent`), the region's id and what it must know of the map
 * and the person. It keeps its own state in a session (`createCreditsSession`),
 * which says when the credits show. Where the popover sits is measured and
 * written straight to its attributes (`popoverWatch`), as it is drawn and
 * before it is painted: `data-placement`, `data-readout-clear`,
 * `data-bar-clear` and `data-settled` are never bound in the template.
 *
 * An opening the person asked for moves focus to the first link once it has
 * drawn, unless focus has moved since they asked. Whatever closes the popover,
 * focus that was inside the element goes back to the button with an explicit
 * `focus()` (Safari does not focus buttons on click). Off the page it holds no
 * timer, listener or observer.
 */
export class CreditsElement extends PrivateElement {
  static override properties: PropertyDeclarations = {
    content: { attribute: false },
    regionId: { attribute: false },
    started: { attribute: false },
    view: { attribute: false },
    reducedMotion: { attribute: false },
    onUserZoom: { attribute: false },
    onCursorLeave: { attribute: false },
  };

  /** Every word and link, or null before the parent has handed it over. */
  declare content: CreditsContent | null;
  /** The popover's id, unique on the page, which the button points at. */
  declare regionId: string;
  /** Whether the map has started. */
  declare started: boolean;
  /** The map's view, or null before the parent has handed it over. */
  declare view: ViewState | null;
  declare reducedMotion: boolean;
  /** Calls a listener on each zoom the person makes, and returns how to stop. */
  declare onUserZoom: CreditsInputs["onUserZoom"];
  /**
   * Called when the pointer leaves the popover for anything but the map. The
   * map keeps the cursor position while the pointer goes onto the popover,
   * which can rise under a resting pointer, so this clears it.
   */
  declare onCursorLeave: (() => void) | undefined;

  readonly #session = createCreditsSession({
    changed: () => this.requestUpdate(),
    returnFocus: () => this.#returnFocus(),
  });
  readonly #outsidePress = heldWhile();
  readonly #roomWatch = heldWhile();
  readonly #readoutWatch = heldWhile();
  readonly #settling = heldWhile();
  readonly #edgeWatch = heldWhile();
  /** The showing the popover was last placed for. */
  #placedShowing: number | undefined;
  /** The last request to open that focus has answered. */
  #answeredRequests = 0;
  /** What had focus when the person last pressed the button. */
  #focusedAtPress: Element | null = null;

  constructor() {
    super();
    this.content = null;
    this.regionId = "";
    this.started = false;
    this.view = null;
    this.reducedMotion = false;
    this.onUserZoom = NO_ZOOMS;
    this.onCursorLeave = undefined;
  }

  override connectedCallback(): void {
    super.connectedCallback();
    // A return to the page takes up again what leaving it let go of.
    this.requestUpdate();
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    // A request not yet answered is for a page the credits have left.
    this.#answeredRequests = this.#session.state.requests;
    this.#session.dispose();
    for (const held of [
      this.#outsidePress,
      this.#roomWatch,
      this.#readoutWatch,
      this.#settling,
      this.#edgeWatch,
    ]) {
      held.stop();
    }
  }

  /** Lit draws an element that has left the page too, which must start nothing. */
  protected override willUpdate(): void {
    const { view } = this;
    if (view === null || !this.isConnected) {
      return;
    }
    this.#session.update({
      view,
      started: this.started,
      reducedMotion: this.reducedMotion,
      onUserZoom: this.onUserZoom,
    });
  }

  protected override render(): unknown {
    const { content } = this;
    if (content === null) {
      return nothing;
    }
    const { open, fading, introStarted } = this.#session.state;
    // No space between tags: it would be text of the page.
    return html`<div
      class=${styles.root}
      data-chrome="attribution"
      data-intro-started=${introStarted ? "true" : nothing}
      @keydown=${this.#onKeyDown}
      @focusin=${this.#onFocusIn}
    >${iconButtonTemplate({
      label: content.buttonLabel,
      icon: INFO_ICON,
      className: styles.onMapIcon,
      expanded: open && !fading,
      controls: this.regionId,
      onClick: () => this.#press(),
    })}<section
      id=${this.regionId}
      aria-label=${content.regionName}
      tabindex="-1"
      ?hidden=${!open}
      data-chrome="attribution-popover"
      data-closing=${fading ? "true" : nothing}
      class=${styles.popover}
      @pointerleave=${this.#onPopoverPointerLeave}
    ><ul class=${styles.list}>${repeat(
      content.entries,
      (entry) => entry.text,
      creditLine,
    )}${aboutLine(content.about)}</ul><span class=${moreCueSticky} data-testid="credits-more" aria-hidden="true"></span></section></div>`;
  }

  protected override updated(): void {
    const popover = this.querySelector<HTMLElement>("section");
    if (popover === null || !this.isConnected) {
      return;
    }
    const state = this.#session.state;
    this.#placeAnew(popover, state);
    this.#watch(popover, state);
    this.#answerRequest(popover, state);
  }

  /** Each new showing starts above the button. */
  #placeAnew(popover: HTMLElement, { showings }: CreditsState): void {
    if (showings !== this.#placedShowing) {
      this.#placedShowing = showings;
      this.#place(popover, "above");
    }
  }

  #place(popover: HTMLElement, placement: Placement): void {
    popover.setAttribute("data-placement", placement);
  }

  /**
   * Before the first paint of an open popover: if the credits overflow the room
   * above the button, they use the room beside the end stack instead. Then
   * everything an open popover watches is brought up to date.
   */
  #watch(popover: HTMLElement, state: CreditsState): void {
    const { open, fading, showings } = state;
    const above = () => popover.getAttribute("data-placement") === "above";
    if (open && above() && wouldScroll(popover)) {
      this.#place(popover, "beside");
    }
    this.#roomWatch.sync(open && above() ? showings : null, () =>
      watchRoom(popover, () => {
        this.#place(popover, "beside");
        this.#watch(popover, this.#session.state);
      }),
    );
    // The placement moves the popover sideways, which is what is measured.
    this.#readoutWatch.sync(
      open ? popover.getAttribute("data-placement") : null,
      () => watchReadoutClear(popover),
    );
    // With reduced motion the offset is never given a transition: even a
    // near-zero one shows the old position for a frame or two before the new one.
    this.#settling.sync(open && !this.reducedMotion ? "open" : null, () =>
      settleAfterAFrame(popover),
    );
    this.#outsidePress.sync(open && !fading ? "open" : null, () =>
      this.#watchOutsidePress(),
    );
    // The list scrolls when it has more rows than room, and says so.
    this.#edgeWatch.sync(open ? showings : null, () =>
      watchScrollEdges(popover),
    );
    if (open) {
      refreshScrollEdges(popover);
    }
  }

  /** A pointer down anywhere outside closes the credits. */
  #watchOutsidePress(): () => void {
    const page = this.ownerDocument;
    const onPointerDown = (event: Event) => {
      if (!(event.target instanceof Node && this.contains(event.target))) {
        this.#session.dismiss();
      }
    };
    page.addEventListener("pointerdown", onPointerDown);
    return () => {
      page.removeEventListener("pointerdown", onPointerDown);
    };
  }

  #press(): void {
    this.#focusedAtPress = this.ownerDocument.activeElement;
    this.#session.toggle();
  }

  /** Focus moves into the popover when the person opens it. */
  #answerRequest(popover: HTMLElement, { open, requests }: CreditsState): void {
    if (requests === this.#answeredRequests) {
      return;
    }
    this.#answeredRequests = requests;
    if (open && this.ownerDocument.activeElement === this.#focusedAtPress) {
      (popover.querySelector<HTMLElement>("a[href]") ?? popover).focus();
    }
  }

  #returnFocus(): void {
    const focused = this.ownerDocument.activeElement;
    if (focused !== null && this.contains(focused)) {
      this.querySelector("button")?.focus();
    }
  }

  #onKeyDown(event: KeyboardEvent): void {
    if (this.#session.state.open && event.key === "Escape") {
      event.preventDefault();
      this.#session.close();
    }
  }

  #onPopoverPointerLeave(event: PointerEvent): void {
    if (!isMapHost(event.relatedTarget)) {
      this.onCursorLeave?.();
    }
  }

  /** Focus arriving during the first showing means the person is reading it. */
  #onFocusIn(): void {
    this.#session.focusEntered();
  }
}

let tag: string | undefined;

/** Defines the element once for this copy of the package, and names it. */
export function defineCredits(): string {
  tag ??= defineUnderFreeName("credits", CreditsElement);
  return tag;
}
