// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors

import {
  announceDetent,
  type ChromeLayout,
  clampHeight,
  computeDetentHeights,
  cycleDetent,
  type DetentHeights,
  inlineDistanceToFarEdge,
  type MessageCatalog,
  nextDetent,
  resolveSnap,
  type SheetDetent,
  type SheetSection,
} from "@mapcairn/core";
import { html, nothing, type PropertyDeclarations } from "lit";
import { ComposedElements } from "../../lit/composedElements";
import { heldWhile } from "../../lit/heldWhile";
import { X_ICON } from "../../lit/icons.generated";
import { memoLast } from "../../lit/memoLast";
import { defineUnderFreeName, PrivateElement } from "../../lit/PrivateElement";
import { elementHost as contentHost } from "../../panels/Section/Section.css";
import {
  defineSheetContent,
  type SheetContentElement,
} from "../../panels/SheetContent/SheetContentElement";
import {
  defineSheetTakeover,
  type SheetTakeoverElement,
} from "../../panels/SheetTakeover/SheetTakeoverElement";
import { elementHost as directionsHost } from "../../tools/Directions/Directions.css";
import {
  type DirectionsPanelElement,
  defineDirectionsPanel,
} from "../../tools/Directions/DirectionsPanelElement";
import { createDirectionsPanelBinding } from "../../tools/Directions/directionsPanelBinding";
import { iconButtonTemplate } from "../../ui/IconButton/iconButtonTemplate";
import { isInputMethodKey } from "../../ui/inputMethod";
import type { Announce } from "../../ui/LiveRegion/announcer";
import {
  refreshScrollEdges,
  type ScrollMoreReader,
  scrollMoreOf,
  watchScrollEdges,
} from "../scrollEdges";
import { scrollFade } from "../scrollFade.css";
import { hasVisibleContent, watchContent } from "./brandContent";
import {
  container as brandContainer,
  slot as brandSlot,
} from "./brandSlot.css";
import * as styles from "./Sheet.css";
import type { SheetBody } from "./sheetBody";
import { focusEnd, loopFocus, scrollIntoSight } from "./sheetFocus";
import {
  DRAG_SLOP_PX,
  handleDirection,
  releaseVelocity,
  type Sample,
  VELOCITY_WINDOW_MS,
} from "./sheetGesture";
import type { SheetWords } from "./sheetWords";

interface Drag {
  readonly pointerId: number;
  /**
   * The element that was pressed, which holds pointer capture. Capturing on
   * the pressed element rather than the header keeps the press and the
   * release on one element, so the browser sends the click that ends a mouse
   * press to the handle and not to the header.
   */
  readonly capture: Element;
  /** Whether the press started on the handle, which receives the click after it. */
  readonly fromHandle: boolean;
  readonly startY: number;
  readonly startHeight: number;
  height: number;
  moved: boolean;
  samples: Sample[];
}

/** Where focus and the content's scroll were, to put back when the content returns. */
interface Place {
  readonly focus: Element | null;
  readonly scrollTop: number;
}

/** The brand node and the row it sits in, kept as one key while both stay the same. */
interface BrandPlacement {
  readonly node: HTMLElement;
  readonly slot: HTMLElement;
}

/**
 * The map options surface, drawn as a private element: a bottom sheet with
 * peek, half and full detents on narrow screens, and a floating side panel in
 * the panel layout. Its parent hands it the words, the layout, the detent and
 * what it holds (`body`); it composes the private elements that fill it.
 *
 * @remarks
 * Sheet layout: a `dialog` labeled by its heading. It is non-modal at peek
 * and half, so the map stays usable. At full it sets `aria-modal`, reports
 * `onModalChange(true)` and loops Tab inside itself. Safari's default Tab
 * skips links and buttons, so the keydown loop cannot see focus reach the
 * last control there; at full the sheet also has an empty focus sentinel at
 * each end, and the browser's own Tab landing on one sends focus round to the
 * other end. The handle is a "Resize panel" button: Enter or Space cycles
 * detents, the arrow keys step them, and the handle and header can be
 * dragged, with rubber-banding past the ends and a velocity-aware snap on
 * release. Detent changes are announced. The top edge and detent are
 * published for the bottom slots, once per animation frame while dragging.
 *
 * Panel layout: a `complementary` region labeled by its heading, never
 * modal, with no handle. It publishes its right edge so bottom-start can move
 * clear of it.
 *
 * Both: focus moves to the heading as the sheet opens, and `restoreFocus`
 * runs after it closes. Escape and Close call `onClose`. One element serves
 * both layouts (its role and `data-layout` change) so content stays mounted
 * across a rotation. The detent heights take no bottom safe-area inset; the
 * content pads for it.
 *
 * It has one heading and one Close. What replaces the content for a while
 * (`body.takeover`) is drawn under its own title while the content stays,
 * hidden. When what is shown changes and focus was in the sheet or nowhere,
 * focus moves to the heading; going back to the content puts focus and scroll
 * where they were.
 *
 * What it published, the animation frame, the observers and the brand's place
 * are let go when it leaves the page and when what they watch is replaced.
 */
export class SheetElement extends PrivateElement {
  static override properties: PropertyDeclarations = {
    surfaceId: { attribute: false },
    testId: { attribute: false },
    idPrefix: { attribute: false },
    open: { attribute: false },
    heading: { attribute: false },
    layout: { attribute: false },
    detent: { attribute: false },
    viewportHeight: { attribute: false },
    words: { attribute: false },
    messages: { attribute: false },
    brand: { attribute: false },
    body: { attribute: false },
  };

  /** The id of the surface, for `aria-controls` on the control that opens it. */
  declare surfaceId: string;
  /** The surface's `data-testid`. */
  declare testId: string;
  /** Starts the ids inside, such as the title's. Unique on the page. */
  declare idPrefix: string;
  /** Whether the sheet is shown. */
  declare open: boolean;
  /** The heading text, which also names the dialog or region. */
  declare heading: string;
  /** Bottom sheet on narrow, tall screens, else the side panel. */
  declare layout: ChromeLayout;
  /** The current detent. Used only in the sheet layout. */
  declare detent: SheetDetent;
  /** The height of the chrome container, in CSS pixels, which the detents are taken from. */
  declare viewportHeight: number;
  /** The names of the handle and of Close, or null before the parent has handed them over. */
  declare words: SheetWords | null;
  /** The active catalog, which the content is drawn with, or null before it is handed over. */
  declare messages: MessageCatalog | null;
  /**
   * The host's decorative brand container. It is drawn in a row above the
   * side panel's title while it holds something to see, and the element never
   * fills it. The bottom sheet has no room for it.
   */
  declare brand: HTMLElement | undefined;
  /** What the sheet holds below its title, or null while it holds nothing. */
  declare body: SheetBody | null;

  /** Says what happened, through the page's one live region. */
  announce: Announce = () => {};
  /** Whether the person prefers reduced motion, read when a section scrolls. */
  reducedMotion = false;
  /** The app's single close action (Close button and Escape). */
  onClose: (() => void) | undefined = undefined;
  /** Called when the person moves the sheet to another detent. The parent keeps it and hands it back as `detent`. */
  onDetentChange: ((detent: SheetDetent) => void) | undefined = undefined;
  /** Called with true while the sheet is modal (open at the full detent in the sheet layout), and false otherwise. */
  onModalChange: ((modal: boolean) => void) | undefined = undefined;
  /** Called after the sheet closes, to put focus back where it came from. */
  restoreFocus: (() => void) | undefined = undefined;
  /** Publishes the top edge, px from the top of the chrome container, or null when closed. */
  publishSheetTop: ((px: number | null) => void) | undefined = undefined;
  /** Publishes the top edge on a frame of a drag, as `publishSheetTop` does but without a measurement; the end of the drag publishes through `publishSheetTop`, which measures if the lifts moved. */
  publishSheetDrag: ((px: number) => void) | undefined = undefined;
  /** Publishes the detent while open in the sheet layout, else null. */
  publishSheetDetent: ((detent: SheetDetent | null) => void) | undefined =
    undefined;
  /** Publishes the panel's far edge while open in the panel layout, else null. */
  publishPanelEdge: ((px: number | null) => void) | undefined = undefined;

  readonly #composed = new ComposedElements();
  readonly #edgeWatch = heldWhile();
  readonly #brandWatch = heldWhile();
  readonly #brandPlace = heldWhile();
  readonly #moreWatch = heldWhile();
  #moreFrame: number | null = null;
  readonly #heightsMemo = memoLast<DetentHeights>();
  readonly #placed = memoLast<true>();
  readonly #published = memoLast<true>();
  readonly #modalReported = memoLast<true>();
  #directions:
    | {
        readonly element: DirectionsPanelElement;
        readonly binding: ReturnType<typeof createDirectionsPanelBinding>;
      }
    | undefined;
  #drag: Drag | null = null;
  #frame: number | null = null;
  #suppressClick = false;
  /** The surface whose panel edge is watched, null for none, undefined before the first look. */
  #edgeOf: HTMLElement | null | undefined = undefined;
  #brandShown = false;
  #brandPair: BrandPlacement | null = null;
  #wasOpen = false;
  #announcedDetent: SheetDetent | null = null;
  #notedSection: SheetSection | undefined;
  /** The key of what last replaced the content, undefined while the content showed. */
  #shownKey: string | undefined;
  /** Where focus and scroll were just before this draw. */
  #held: Place = { focus: null, scrollTop: 0 };
  /** Whether the sheet is putting focus back, which keeps the scroll it put back with it. */
  #restoringFocus = false;
  /** Where they were in the content when something replaced it. */
  #left: Place | null = null;

  constructor() {
    super();
    this.surfaceId = "";
    this.testId = "";
    this.idPrefix = "";
    this.open = false;
    this.heading = "";
    this.layout = "sheet";
    this.detent = "half";
    this.viewportHeight = 0;
    this.words = null;
    this.messages = null;
    this.brand = undefined;
    this.body = null;
  }

  /** Moves focus to the heading, so what the sheet now shows is read. */
  focusTitle(): void {
    this.#surface?.querySelector<HTMLElement>(`.${styles.title}`)?.focus();
  }

  override connectedCallback(): void {
    super.connectedCallback();
    // A return to the page takes up again what leaving it let go of.
    this.requestUpdate();
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    this.#release();
  }

  /** Resolves when this and everything it composes have drawn. */
  protected override async getUpdateComplete(): Promise<boolean> {
    const done = await super.getUpdateComplete();
    await this.#composed.settled();
    return done;
  }

  get #isSheet(): boolean {
    return this.layout === "sheet";
  }

  get #modal(): boolean {
    return this.open && this.#isSheet && this.detent === "full";
  }

  get #heights(): DetentHeights {
    return this.#heightsMemo([this.viewportHeight], () =>
      computeDetentHeights({
        viewportHeight: this.viewportHeight,
        insetBottom: 0,
      }),
    );
  }

  get #surface(): HTMLElement | null {
    return this.querySelector<HTMLElement>(':scope > [data-chrome="sheet"]');
  }

  get #titleId(): string {
    return `${this.idPrefix}-title`;
  }

  get #scroller(): HTMLElement | null {
    return (
      this.#surface?.querySelector<HTMLElement>(`.${styles.content}`) ?? null
    );
  }

  /** Notes where focus and scroll are before the draw that may replace the content. */
  protected override willUpdate(): void {
    this.#held = {
      focus: this.ownerDocument.activeElement,
      scrollTop: this.#scroller?.scrollTop ?? 0,
    };
  }

  protected override render(): unknown {
    const { words } = this;
    if (words === null) {
      return nothing;
    }
    this.#composed.begin();
    const body = this.#drawBody();
    this.#composed.end();
    if (this.#composed.get("directions") === undefined) {
      this.#directions = undefined;
    }
    const isSheet = this.#isSheet;
    const modal = this.#modal;
    // A space between two tags is text of the page, so tags meet.
    return html`<div
      id=${this.surfaceId}
      role=${isSheet ? "dialog" : "complementary"}
      aria-labelledby=${this.#titleId}
      aria-modal=${modal ? "true" : nothing}
      ?inert=${!this.open}
      data-chrome="sheet"
      data-testid=${this.testId}
      data-layout=${this.layout}
      data-state=${this.open ? "open" : "closed"}
      data-detent=${isSheet ? this.detent : nothing}
      class=${styles.surface}
      @keydown=${this.#onKeyDown}
      @focusin=${this.#onFocusIn}
    >${modal ? this.#sentinel("start") : nothing}<div
      class=${styles.header}
      @pointerdown=${this.#onPointerDown}
      @pointermove=${this.#onPointerMove}
      @pointerup=${this.#onPointerUp}
      @pointercancel=${this.#onPointerCancel}
      @lostpointercapture=${this.#onPointerCancel}
    >${isSheet ? this.#handle(words) : nothing}${this.#brandRow()}<h2
      id=${this.#titleId}
      tabindex="-1"
      data-testid="sheet-title"
      class=${styles.title}
    ><bdi>${this.heading}</bdi></h2>${iconButtonTemplate({
      label: words.close,
      icon: X_ICON,
      size: "compact",
      testId: "sheet-close",
      className: styles.close,
      onClick: () => this.onClose?.(),
    })}</div><div class="${styles.content} ${scrollFade}" data-testid="sheet-scroll">${body}</div><span class=${styles.moreCue} data-testid="sheet-more" aria-hidden="true"></span>${modal ? this.#sentinel("end") : nothing}</div>`;
  }

  #handle(words: SheetWords): unknown {
    return html`<button
      type="button"
      aria-label=${words.resize}
      class=${styles.handle}
      @click=${this.#onHandleClick}
      @keydown=${this.#onHandleKeyDown}
    ><span class=${styles.grabber} aria-hidden="true"></span></button>`;
  }

  /**
   * An empty element at one end of the modal sheet that is in the Tab order
   * only to catch focus about to leave the sheet. It never keeps focus: the
   * start sentinel hands it to the last control and the end sentinel to the
   * first. It is a `span` because Safari's default Tab skips buttons.
   */
  #sentinel(at: "start" | "end"): unknown {
    return html`<span
      tabindex="0"
      data-focus-sentinel=${at}
      class=${styles.sentinel}
      @focus=${() => focusEnd(this.#surface, at === "start" ? "last" : "first")}
    ></span>`;
  }

  /**
   * The host's decorative brand in a row above the side panel's title, or
   * nothing in the bottom sheet and while the host has put nothing in it, so no
   * empty row is drawn. The row is `aria-hidden` and `inert`: the brand is
   * decoration, so nothing in it can take focus.
   */
  #brandRow(): unknown {
    const { brand } = this;
    this.#brandShown =
      !this.#isSheet && brand !== undefined && hasVisibleContent(brand);
    if (!this.#brandShown) {
      return nothing;
    }
    return html`<div
      aria-hidden="true"
      class=${styles.brand}
      data-testid="sheet-brand"
    ><div class=${brandSlot} inert></div></div>`;
  }

  #drawBody(): unknown {
    const { body, messages } = this;
    if (body === null || messages === null) {
      return nothing;
    }
    return html`${this.#takeover(body, messages)}${this.#content(body, messages)}${this.#directionsPanel(body, messages)}`;
  }

  #takeover(body: SheetBody, messages: MessageCatalog): unknown {
    if (body.takeover === undefined) {
      return nothing;
    }
    const takeover = this.#composed.take<SheetTakeoverElement>(
      "takeover",
      defineSheetTakeover,
    );
    takeover.className = contentHost;
    takeover.labelledBy = this.#titleId;
    takeover.messages = messages;
    takeover.announce = this.announce;
    takeover.takeover = body.takeover;
    return takeover;
  }

  #content(body: SheetBody, messages: MessageCatalog): unknown {
    if (body.content === undefined) {
      return nothing;
    }
    const content = this.#composed.take<SheetContentElement>(
      "content",
      defineSheetContent,
    );
    content.className = contentHost;
    content.hidden = body.takeover !== undefined;
    content.idPrefix = `${this.idPrefix}-body`;
    content.messages = messages;
    content.announce = this.announce;
    content.reducedMotion = this.reducedMotion;
    content.parts = body.content.parts;
    return content;
  }

  #directionsPanel(body: SheetBody, messages: MessageCatalog): unknown {
    if (body.directions === undefined) {
      return nothing;
    }
    const panel = this.#composed.take<DirectionsPanelElement>(
      "directions",
      defineDirectionsPanel,
    );
    panel.className = directionsHost;
    if (this.#directions?.element !== panel) {
      this.#directions = {
        element: panel,
        binding: createDirectionsPanelBinding(),
      };
    }
    this.#directions.binding.draw(panel, body.directions, {
      headingId: `${this.idPrefix}-body`,
      messages,
      announce: this.announce,
    });
    return panel;
  }

  /** Lit draws an element that has left the page too, which must start nothing. */
  protected override updated(): void {
    const surface = this.#surface;
    if (!this.isConnected || surface === null) {
      this.#release();
      return;
    }
    this.#dropDragWhenShut();
    this.#place(surface);
    this.#publish();
    this.#watchPanelEdge(surface);
    this.#reportModal();
    this.#announceDetentChange();
    this.#settleFocus();
    this.#watchBrand();
    this.#placeBrand(surface);
    this.#watchMore();
  }

  /** Places the sheet so `height` px of it shows. Transform only. */
  #applyHeight(height: number): void {
    this.#surface?.style.setProperty(
      "--sheet-offset",
      `${this.#heights.full - height}px`,
    );
  }

  /**
   * What is left to scroll to in the content, counting only what the screen
   * shows: at peek and half the sheet's lower part is off screen, and the
   * content's end padding holds it.
   */
  readonly #readMore: ScrollMoreReader = (content) => {
    const offset = this.#isSheet
      ? Number.parseFloat(
          this.#surface?.style.getPropertyValue("--sheet-offset") ?? "0",
        )
      : 0;
    return scrollMoreOf(content, Number.isFinite(offset) ? offset : 0);
  };

  /** Keeps `data-scroll-more` on the content current as it scrolls and as it or what it holds resizes. */
  #watchMore(): void {
    const content = this.#scroller;
    // Both layouts fade the edge that has more behind it; only the sheet has a cue.
    if (content === null || !this.open) {
      this.#moreWatch.stop();
      return;
    }
    // What the content holds is replaced as the sheet changes section, so the
    // children are watched afresh when the first of them is another node.
    this.#moreWatch.sync(content.firstElementChild ?? content, () =>
      watchScrollEdges(content, this.#readMore),
    );
    this.#scheduleMoreRefresh();
  }

  /**
   * Sizes and places the sheet for the detent. It does so when the detent, the
   * heights or the node change, never while a drag holds the sheet somewhere
   * else, so an update for another reason cannot undo it.
   */
  #place(surface: HTMLElement): void {
    if (!this.#isSheet) {
      return;
    }
    const heights = this.#heights;
    this.#placed([surface, heights, this.detent], () => {
      surface.style.setProperty("--sheet-full-height", `${heights.full}px`);
      surface.style.setProperty(
        "--sheet-offset",
        `${heights.full - heights[this.detent]}px`,
      );
      return true;
    });
  }

  /**
   * Publishes the edges the bottom slots ride above or beside, in the frame
   * the sheet draws, so the slots move with it.
   */
  #publish(): void {
    const showing = this.open && this.#isSheet;
    // A callback it is given later is told the current values, as an effect
    // that depends on it was.
    this.#published(
      [
        showing,
        this.detent,
        this.#heights,
        this.viewportHeight,
        this.publishSheetTop,
        this.publishSheetDetent,
      ],
      () => {
        if (showing) {
          this.publishSheetTop?.(
            this.viewportHeight - this.#heights[this.detent],
          );
          this.publishSheetDetent?.(this.detent);
        } else {
          this.publishSheetTop?.(null);
          this.publishSheetDetent?.(null);
        }
        return true;
      },
    );
  }

  /**
   * Publishes the panel's far edge while it is open in the panel layout, and
   * again when it resizes. A different surface node starts the watch afresh.
   */
  #watchPanelEdge(surface: HTMLElement): void {
    const watched = this.open && !this.#isSheet ? surface : null;
    if (watched === this.#edgeOf) {
      return;
    }
    this.#edgeOf = watched;
    if (watched === null) {
      this.publishPanelEdge?.(null);
    }
    this.#edgeWatch.sync(watched, () => {
      const publish = () => {
        this.publishPanelEdge?.(
          inlineDistanceToFarEdge({
            offsetLeft: surface.offsetLeft,
            offsetWidth: surface.offsetWidth,
            containerWidth: surface.offsetParent?.clientWidth ?? 0,
            direction:
              getComputedStyle(surface).direction === "rtl" ? "rtl" : "ltr",
          }),
        );
      };
      publish();
      const observer =
        typeof ResizeObserver === "undefined"
          ? null
          : new ResizeObserver(publish);
      observer?.observe(surface);
      return () => observer?.disconnect();
    });
  }

  #reportModal(): void {
    const modal = this.#modal;
    this.#modalReported([modal, this.onModalChange], () => {
      this.onModalChange?.(modal);
      return true;
    });
  }

  /** Announces detent changes, but not the detent the sheet opened at. */
  #announceDetentChange(): void {
    if (!this.open || !this.#isSheet) {
      this.#announcedDetent = null;
      return;
    }
    if (
      this.#announcedDetent !== null &&
      this.#announcedDetent !== this.detent
    ) {
      this.announce(announceDetent(this.detent));
    }
    this.#announcedDetent = this.detent;
  }

  /**
   * Follows what replaced the content, or the content's return, then asks the
   * content to bring a new section into view, then moves focus to the heading
   * as the sheet opens, in that order: the content notes where focus is as it
   * is asked, and leaves the title its focus when the title took it since. A
   * section asked for while the content is replaced waits for its return. A tap
   * that found what replaced the content is answered with focus on the heading.
   * After the sheet closes, once the page has drawn what that brought, focus
   * goes back to where it came from.
   */
  #settleFocus(): void {
    this.#followTakeover();
    this.#arriveAtSection();
    this.#composed
      .get<SheetTakeoverElement>("takeover")
      ?.arrive(() => this.focusTitle());
    if (this.open && !this.#wasOpen) {
      this.focusTitle();
    }
    if (!this.open && this.#wasOpen) {
      // After the commit that closed it, so a control that came back with the
      // sheet's closing (a resumed toolbar) is on the page to take focus.
      // Not for a sheet that has been opened again or has left the page since.
      queueMicrotask(() => {
        if (this.isConnected && !this.open) {
          this.restoreFocus?.();
        }
      });
    }
    this.#wasOpen = this.open;
  }

  /** Asks the content for a section it has not been asked for, while it shows. */
  #arriveAtSection(): void {
    if (this.body?.takeover !== undefined) {
      return;
    }
    const section = this.body?.content?.section;
    const opened = section === this.#notedSection ? undefined : section;
    this.#notedSection = section;
    this.#composed.get<SheetContentElement>("content")?.arrive(opened);
  }

  /**
   * Starts what replaced the content at the top, keeping the place left in the
   * content, and puts that place back with the content. Focus that was in the
   * sheet, or nowhere, follows; focus elsewhere on the page is left alone.
   */
  #followTakeover(): void {
    const shown = this.#shownKey;
    const key = this.body?.takeover?.key;
    this.#shownKey = key;
    if (!this.open || !this.#wasOpen) {
      this.#left = null;
      return;
    }
    if (key === shown) {
      return;
    }
    if (shown === undefined) {
      this.#left = this.#held;
    }
    const left = key === undefined ? this.#left : null;
    const scroller = this.#scroller;
    if (scroller) {
      scroller.scrollTop = left?.scrollTop ?? 0;
    }
    const { focus } = this.#held;
    const free =
      focus === this.ownerDocument.body || this.#surface?.contains(focus);
    if (!free) {
      return;
    }
    const origin = left?.focus;
    if (
      origin instanceof HTMLElement &&
      origin.isConnected &&
      this.#composed.get<SheetContentElement>("content")?.contains(origin)
    ) {
      this.#restoringFocus = true;
      origin.focus({ preventScroll: true });
      this.#restoringFocus = false;
    } else {
      this.focusTitle();
    }
  }

  /** Redraws the brand row when what the host put in its container changes. */
  #watchBrand(): void {
    const { brand } = this;
    if (brand === undefined) {
      this.#brandWatch.stop();
      return;
    }
    this.#brandWatch.sync(brand, () => {
      // Something may have changed between the draw and the watch.
      if (hasVisibleContent(brand) !== this.#brandShown) {
        this.requestUpdate();
      }
      return watchContent(brand, () => this.requestUpdate());
    });
  }

  /**
   * Puts the brand container into its row. The container is the host's and
   * outlives this sheet, so a redraw moves it again and leaving the row, or the
   * page, takes it out of the row and leaves what the host put in it where it
   * was.
   */
  #placeBrand(surface: HTMLElement): void {
    const node = this.brand;
    const slot = this.#brandShown
      ? surface.querySelector<HTMLElement>(`.${brandSlot}`)
      : null;
    if (node === undefined || slot === null) {
      this.#brandPair = null;
      this.#brandPlace.stop();
      return;
    }
    if (this.#brandPair?.node !== node || this.#brandPair.slot !== slot) {
      this.#brandPair = { node, slot };
    }
    this.#brandPlace.sync(this.#brandPair, () => {
      node.classList.add(brandContainer);
      slot.append(node);
      return () => {
        node.classList.remove(brandContainer);
        if (node.parentElement === slot) {
          node.remove();
        }
      };
    });
  }

  /**
   * Ends a drag held on a sheet that has closed or left the sheet layout, so
   * its later frames and its release publish no top, and puts the sheet back
   * where its detent says, which the next placing does once the memo is reset.
   */
  #dropDragWhenShut(): void {
    if ((this.open && this.#isSheet) || this.#drag === null) {
      return;
    }
    if (this.#frame !== null) {
      cancelAnimationFrame(this.#frame);
      this.#frame = null;
    }
    this.#endDrag(this.#drag);
    this.#placed([], () => true);
  }

  /** Lets go of everything the sheet published and every watch, when it leaves the page. */
  #release(): void {
    this.#edgeWatch.stop();
    this.#brandWatch.stop();
    this.#brandPlace.stop();
    this.#moreWatch.stop();
    if (this.#moreFrame !== null) {
      cancelAnimationFrame(this.#moreFrame);
      this.#moreFrame = null;
    }
    this.#brandPair = null;
    if (this.#frame !== null) {
      cancelAnimationFrame(this.#frame);
      this.#frame = null;
    }
    if (this.#drag !== null) {
      this.#endDrag(this.#drag);
    }
    this.publishSheetTop?.(null);
    this.publishSheetDetent?.(null);
    this.publishPanelEdge?.(null);
    this.#edgeOf = undefined;
    // Back on the page it is a sheet that opens, as one that is mounted again is.
    this.#wasOpen = false;
    this.#announcedDetent = null;
    this.#notedSection = undefined;
    this.#shownKey = undefined;
    this.#left = null;
    this.#placed([], () => true);
    this.#published([], () => true);
    this.#modalReported([], () => true);
  }

  #schedulePublish(): void {
    if (this.#frame !== null) {
      return;
    }
    this.#frame = requestAnimationFrame(() => {
      this.#frame = null;
      if (this.#drag) {
        this.publishSheetDrag?.(this.viewportHeight - this.#drag.height);
      }
    });
  }

  /**
   * Reads the content's scroll state two frames on, when the sheet has been
   * placed or a drag has ended, never on each frame of a drag. Reading it
   * forces a layout, which in the frame that starts the slide holds the slide
   * back by a frame.
   */
  #scheduleMoreRefresh(): void {
    if (this.#moreFrame !== null) {
      cancelAnimationFrame(this.#moreFrame);
    }
    this.#moreFrame = requestAnimationFrame(() => {
      this.#moreFrame = requestAnimationFrame(() => {
        this.#moreFrame = null;
        const content = this.#scroller;
        if (content !== null) {
          refreshScrollEdges(content, this.#readMore);
        }
      });
    });
  }

  #endDrag(drag: Drag): void {
    this.#drag = null;
    this.#surface?.removeAttribute("data-dragging");
    if (drag.capture.hasPointerCapture?.(drag.pointerId)) {
      drag.capture.releasePointerCapture(drag.pointerId);
    }
  }

  readonly #onPointerDown = (event: PointerEvent): void => {
    const target = event.target as Element;
    const handle = this.#surface?.querySelector(`.${styles.handle}`);
    const fromHandle = handle?.contains(target) === true;
    const onOtherButton = target.closest("button") !== null && !fromHandle;
    if (
      !this.#isSheet ||
      !this.open ||
      this.#drag !== null ||
      onOtherButton ||
      (event.pointerType === "mouse" && event.button !== 0)
    ) {
      return;
    }
    // Capture on the pressed element, not the header: see `Drag.capture`.
    // Moves and the release still bubble to the header's handlers.
    target.setPointerCapture(event.pointerId);
    const height = this.#heights[this.detent];
    this.#drag = {
      pointerId: event.pointerId,
      capture: target,
      fromHandle,
      startY: event.clientY,
      startHeight: height,
      height,
      moved: false,
      samples: [{ time: performance.now(), y: event.clientY }],
    };
    this.#suppressClick = false;
    this.#surface?.setAttribute("data-dragging", "true");
  };

  readonly #onPointerMove = (event: PointerEvent): void => {
    const drag = this.#drag;
    if (!drag || drag.pointerId !== event.pointerId) {
      return;
    }
    const time = performance.now();
    const delta = drag.startY - event.clientY;
    drag.moved ||= Math.abs(delta) > DRAG_SLOP_PX;
    drag.height = clampHeight(drag.startHeight + delta, this.#heights);
    drag.samples = [
      ...drag.samples.filter(
        (sample) => time - sample.time <= VELOCITY_WINDOW_MS * 2,
      ),
      { time, y: event.clientY },
    ];
    this.#applyHeight(drag.height);
    this.#schedulePublish();
  };

  readonly #onPointerUp = (event: PointerEvent): void => {
    const drag = this.#drag;
    if (!drag || drag.pointerId !== event.pointerId) {
      return;
    }
    this.#endDrag(drag);
    this.#scheduleMoreRefresh();
    const heights = this.#heights;
    if (!drag.moved) {
      // The wobble under the slop already moved the sheet; put it back.
      this.#applyHeight(heights[this.detent]);
      this.publishSheetTop?.(this.viewportHeight - heights[this.detent]);
      return;
    }
    // Only the handle gets a click after a drag; a flag set for a drag from
    // the heading would never be consumed.
    this.#suppressClick = drag.fromHandle;
    const snapped = resolveSnap({
      heights,
      currentHeight: drag.height,
      velocityPxPerSecond: releaseVelocity(drag.samples, {
        time: performance.now(),
        y: event.clientY,
      }),
    });
    this.#applyHeight(heights[snapped]);
    this.publishSheetTop?.(this.viewportHeight - heights[snapped]);
    if (snapped !== this.detent) {
      this.onDetentChange?.(snapped);
    }
  };

  /**
   * Abandons a live drag and settles back on the current detent. Used for
   * `pointercancel` and for `lostpointercapture`, which also follows every
   * normal release (by then there is no live drag, so it does nothing).
   */
  readonly #onPointerCancel = (event: PointerEvent): void => {
    const drag = this.#drag;
    if (!drag || drag.pointerId !== event.pointerId) {
      return;
    }
    this.#endDrag(drag);
    this.#scheduleMoreRefresh();
    const heights = this.#heights;
    this.#applyHeight(heights[this.detent]);
    this.publishSheetTop?.(this.viewportHeight - heights[this.detent]);
  };

  readonly #onHandleClick = (event: MouseEvent): void => {
    const suppress = this.#suppressClick;
    this.#suppressClick = false;
    // A click with no pointer press (detail 0, from Enter or Space) always
    // cycles, even when a drag left the flag set because no click followed it.
    if (suppress && event.detail !== 0) {
      return;
    }
    this.onDetentChange?.(cycleDetent(this.detent));
  };

  readonly #onHandleKeyDown = (event: KeyboardEvent): void => {
    const direction = handleDirection(event.key);
    if (!direction) {
      return;
    }
    event.preventDefault();
    const next = nextDetent(this.detent, direction);
    if (next !== this.detent) {
      this.onDetentChange?.(next);
    }
  };

  /**
   * Brings a control that takes focus from the keyboard under the fold of a
   * sheet below its full detent, or under a soft keyboard, up into sight. A
   * press or tap focuses a control that is already under the person's finger,
   * so it is left where it is, and so is a focus the sheet restores itself.
   */
  readonly #onFocusIn = (event: FocusEvent): void => {
    const scroller = this.#scroller;
    const control = event.target;
    if (
      this.#restoringFocus ||
      !this.#isSheet ||
      !scroller ||
      !(control instanceof HTMLElement) ||
      !scroller.contains(control) ||
      !control.matches(":focus-visible")
    ) {
      return;
    }
    const hidden = Number.parseFloat(
      this.#surface?.style.getPropertyValue("--sheet-offset") ?? "",
    );
    const viewport = this.ownerDocument.defaultView?.visualViewport;
    scrollIntoSight(
      scroller,
      control,
      Number.isNaN(hidden) ? 0 : hidden,
      viewport ? viewport.offsetTop + viewport.height : undefined,
    );
  };

  readonly #onKeyDown = (event: KeyboardEvent): void => {
    if (!this.open || isInputMethodKey(event)) {
      return;
    }
    if (event.key === "Escape") {
      event.preventDefault();
      this.onClose?.();
      return;
    }
    if (
      event.key === "Tab" &&
      this.#modal &&
      loopFocus(event.currentTarget as HTMLElement, event.shiftKey)
    ) {
      event.preventDefault();
    }
  };
}

let tag: string | undefined;

/** Defines the element once for this copy of the package, and names it. */
export function defineSheet(): string {
  tag ??= defineUnderFreeName("sheet", SheetElement);
  return tag;
}
