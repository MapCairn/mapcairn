// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { html, nothing, type PropertyDeclarations } from "lit";
import { defineMapKey } from "../../layers/MapKeyElement";
import { mapKeyPart } from "../../layers/mapKeyPart";
import { ComposedElements } from "../../lit/composedElements";
import type { LeafElements, LeafPart } from "../../lit/leafPart";
import { defineUnderFreeName, PrivateElement } from "../../lit/PrivateElement";
import { setClassNameIfChanged } from "../../lit/writeIfChanged";
import type { DrawToolbarElement } from "../../tools/DrawToolbar/DrawToolbarElement";
import { defineDrawToolbar } from "../../tools/DrawToolbar/DrawToolbarElement";
import { drawToolbarPart } from "../../tools/DrawToolbar/drawToolbarPart";
import { registerDrawToolbarTargets } from "../../tools/DrawToolbar/drawToolbarTargets";
import { defineMeasureToolbar } from "../../tools/MeasureToolbar/MeasureToolbarElement";
import { measureToolbarPart } from "../../tools/MeasureToolbar/measureToolbarPart";
import type { SearchPillElement } from "../../tools/SearchPill/SearchPillElement";
import { defineSearchPill } from "../../tools/SearchPill/SearchPillElement";
import { searchPillPart } from "../../tools/SearchPill/searchPillPart";
import type { TourCardElement } from "../../tools/Tour/TourCardElement";
import { defineTourCard } from "../../tools/Tour/TourCardElement";
import {
  createTourCardBehaviour,
  leaveTourCard,
  type TourCardBehaviour,
} from "../../tools/Tour/tourCardBehaviour";
import { createTourCardContent } from "../../tools/Tour/tourCardContent";
import { tourCardPart } from "../../tools/Tour/tourCardPart";
import { defineStatusMessage } from "../../ui/StatusMessage/StatusMessageElement";
import { statusMessagePart } from "../../ui/StatusMessage/statusMessagePart";
import { attributionPart } from "../Attribution/attributionPart";
import { defineCredits } from "../Attribution/CreditsElement";
import type { EndStackElement } from "../EndStack/EndStackElement";
import { defineEndStack } from "../EndStack/EndStackElement";
import { endStackPart } from "../EndStack/endStackPart";
import { registerEndStackTargets } from "../EndStack/endStackTargets";
import type { FocusTargets } from "../focusTargets";
import { defineReadout } from "../MapReadout/ReadoutElement";
import { readoutPart } from "../MapReadout/readoutPart";
import { createReadoutPartProps } from "../MapReadout/readoutPartProps";
import { defineSheet, type SheetElement } from "../Sheet/SheetElement";
import { sheetPart } from "../Sheet/sheetPart";
import { createSheetWords } from "../Sheet/sheetWords";
import type { ToolBarElement } from "../ToolBar/ToolBarElement";
import { defineToolBar } from "../ToolBar/ToolBarElement";
import { toolBarPart } from "../ToolBar/toolBarPart";
import { registerToolBarTargets } from "../ToolBar/toolBarTargets";
import type { SlotName } from "./chromeMeasure";
import type { BottomCentreUse, ChromePartProps } from "./chromePart";
import type { ChromeSession, ChromeState } from "./chromeSession";
import * as styles from "./MapChrome.css";

/** The slots the session measures, in the order the element hands them over. */
const SLOTS: readonly SlotName[] = [
  "top-start",
  "bar",
  "tour",
  "map-key",
  "end-stack",
  "bottom-start",
  "bottom-centre",
  "bottom-end",
];

/**
 * The private elements the chrome draws, by their keys: each tag is the one
 * this copy of the package defined, so a second copy on the page draws its own.
 */
const LEAF_TAGS = {
  credits: defineCredits,
  draw: defineDrawToolbar,
  endStack: defineEndStack,
  mapKey: defineMapKey,
  measure: defineMeasureToolbar,
  readout: defineReadout,
  search: defineSearchPill,
  sheet: defineSheet,
  status: defineStatusMessage,
  toolBar: defineToolBar,
  tour: defineTourCard,
} as const;

type LeafTagKey = keyof typeof LEAF_TAGS;

/** Whether a use is of the given kind, for finding it in the bottom centre. */
function usedAs<Kind extends BottomCentreUse["kind"]>(
  uses: readonly BottomCentreUse[],
  kind: Kind,
): Extract<BottomCentreUse, { kind: Kind }> | undefined {
  return uses.find(
    (use): use is Extract<BottomCentreUse, { kind: Kind }> => use.kind === kind,
  );
}

/**
 * Everything floating over one map, drawn as a private element: the root the
 * session measures, the slots on its grid, the part of each slot as an element
 * of its own, and the box the map's region is lent.
 *
 * @remarks
 * - It draws one template. DOM order is reading order: top-start, tour, the
 *   bar (panel layout only), end-stack, the sheet, the map's box (a `main` landmark or a plain `div`,
 *   chosen once, as the first render finds `mainLandmark`), the map key, the bar
 *   (sheet layout only), then bottom-start, bottom-centre and bottom-end. The host has no box of its own
 *   (`display: contents`).
 * - Each part is a private element it takes from {@link ComposedElements} under
 *   a key and configures with the part's own `configure`. Right after it has
 *   drawn (in `updated`) it has each of them render at once (`flush`), and then does what a part's wrapper does
 *   besides drawing: registers the focus targets and runs the tour card's rules.
 *   It does not await `updateComplete` for the parts: the session measures the
 *   slots in the same commit and the sheet publishes its edges in it, and
 *   `DESIGN.md` says why this one parent forces its children to render.
 * - It is the only writer of what the session is told it drew: the slots, then
 *   `attach`, then the layout, `drawn` with the state it drew, and `setModal`.
 *   A slot that comes or goes, and a new layout, are measured again.
 * - `beforePaint` of the tour card runs in `willUpdate`, before the DOM
 *   changes, so focus is given up before the slot is made `inert`.
 * - The map's box is the page's to fill: the template draws nothing in it, so
 *   what is put there (`backgroundBox`) is left alone as the element draws again.
 */
export class MapChromeElement extends PrivateElement {
  static override properties: PropertyDeclarations = {
    session: { attribute: false },
    state: { attribute: false },
    modal: { attribute: false },
    mainLandmark: { attribute: false },
    tourSide: { attribute: false },
    topStart: { attribute: false },
    tour: { attribute: false },
    bar: { attribute: false },
    endStack: { attribute: false },
    sheet: { attribute: false },
    mapKey: { attribute: false },
    bottomStart: { attribute: false },
    bottomCentre: { attribute: false },
    bottomEnd: { attribute: false },
  };

  /**
   * The session that measures this chrome, or null before the parent has handed
   * it over. The element attaches to it once, when it first draws, so it must be
   * one session for the element's life: a parent that has a new one makes a new
   * element.
   */
  declare session: ChromeSession | null;
  /** The state the chrome draws, or null before the parent has handed it over. */
  declare state: ChromeState | null;
  declare modal: boolean;
  declare mainLandmark: boolean;
  declare tourSide: "start" | "end";
  declare topStart: ChromePartProps["topStart"];
  declare tour: ChromePartProps["tour"];
  declare bar: ChromePartProps["bar"];
  declare endStack: ChromePartProps["endStack"];
  declare sheet: ChromePartProps["sheet"];
  declare mapKey: ChromePartProps["mapKey"];
  declare bottomStart: ChromePartProps["bottomStart"];
  declare bottomCentre: ChromePartProps["bottomCentre"];
  declare bottomEnd: ChromePartProps["bottomEnd"];

  readonly #composed = new ComposedElements();
  readonly #wordsOf = createSheetWords();
  readonly #readoutOf = createReadoutPartProps();
  readonly #tourContentOf = createTourCardContent();
  /** What lets go of the focus targets each part registered, by the part's key. */
  readonly #releases = new Map<string, () => void>();
  readonly #slotNodes = new Map<SlotName, HTMLElement>();
  /** The elements taken by this render, which `updated` has render at once. */
  #drawn: PrivateElement[] = [];
  #behaviour: TourCardBehaviour | null = null;
  #landmark: boolean | null = null;
  /** Whether the element has left the page since it was last in it. */
  #left = false;
  #detach: (() => void) | null = null;
  #measuredLayout: ChromeState["layout"] | null = null;
  #toldModal: boolean | null = null;
  #presence: string | null = null;

  constructor() {
    super();
    this.session = null;
    this.state = null;
    this.modal = false;
    this.mainLandmark = true;
    this.tourSide = "start";
    this.tour = null;
    this.bottomCentre = null;
  }

  /** The box the map's region is drawn into, once the chrome has drawn, else null. */
  get backgroundBox(): HTMLElement | null {
    return (
      this.#root()?.querySelector<HTMLElement>(
        `:scope > .${styles.background}`,
      ) ?? null
    );
  }

  /** Moves focus to the sheet's heading, so a newly dropped pin's card is read. */
  focusSheetTitle(): void {
    this.#composed.get<SheetElement>("sheet")?.focusTitle();
  }

  override connectedCallback(): void {
    super.connectedCallback();
    this.#left = false;
    // The session was let go when the element left the page; it measures again.
    this.requestUpdate();
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    this.#left = true;
    this.#detach?.();
    this.#detach = null;
    this.#behaviour?.release();
    // A target must not outlive its element.
    for (const release of this.#releases.values()) {
      release();
    }
    this.#releases.clear();
  }

  protected override willUpdate(): void {
    this.#releaseBarFocus();
    const { tour } = this;
    if (tour) {
      this.#behaviour ??= createTourCardBehaviour();
      // Before the DOM changes, so focus goes while the slot is not yet inert.
      this.#behaviour.beforePaint({
        hidden: tour.hidden,
        card: this.#composed.get<TourCardElement>("tour") ?? null,
        restoreFocus: tour.focus.restore,
      });
    }
  }

  protected override render(): unknown {
    const { state } = this;
    if (state === null) {
      return nothing;
    }
    this.#drawn = [];
    this.#composed.begin();
    const panel = state.layout === "panel";
    const drawn = html`<div
      data-chrome-root=""
      data-testid="map-chrome"
      data-layout=${state.layout}
      data-bar=${this.#barTakesRow(state) ? "true" : "false"}
      data-hide-bottom=${state.hideBottom ? "true" : "false"}
      class=${styles.root}
    >${this.#topStart()}${this.#tour(state)}${panel ? this.#bar(state) : nothing}${this.#endStack()}${this.#sheet()}${this.#background()}${this.#mapKey(state)}${panel ? nothing : this.#bar(state)}${this.#bottomStart()}${this.#bottomCentre()}${this.#bottomEnd()}</div>`;
    this.#composed.end();
    return drawn;
  }

  protected override updated(): void {
    for (const element of this.#drawn) {
      element.flush();
    }
    // An update that was pending as the element left the page has nobody to
    // tell: the session was let go and the focus targets released. (An element
    // that has not been in the page yet is told about, as a plain owner flushes
    // it before it puts it there.)
    if (this.#left) {
      return;
    }
    this.#registerTargets();
    this.#runTourRules();
    this.#tellSession();
  }

  /** The element of a part under a key, configured from its props, and noted to be drawn at once. */
  #leaf<Key extends LeafTagKey, Props>(
    key: string,
    part: LeafPart<Key, Props>,
    props: Props,
  ): LeafElements[Key] {
    const element = this.#composed.take<LeafElements[Key] & PrivateElement>(
      key,
      LEAF_TAGS[part.element],
    );
    if (part.className) {
      setClassNameIfChanged(element, part.className);
    }
    part.configure(element, props);
    this.#drawn.push(element);
    return element;
  }

  /** A slot's wrapper, which the session measures, or nothing when the slot has nothing. */
  #slot(name: SlotName, className: string, content: unknown): unknown {
    if (content === nothing) {
      return nothing;
    }
    return html`<div
      data-chrome=${name}
      class=${className}
      ?inert=${this.modal}
    >${content}</div>`;
  }

  #topStart(): unknown {
    const { topStart } = this;
    return this.#slot(
      "top-start",
      styles.topStart,
      topStart ? this.#leaf("search", searchPillPart, topStart) : nothing,
    );
  }

  #tour(state: ChromeState): unknown {
    const { tour } = this;
    if (!tour) {
      return nothing;
    }
    const { tour: view, messages, welcome, ending, focus } = tour;
    const content = this.#tourContentOf(messages, {
      state: view.state,
      step: view.step,
      welcome,
      ending,
    });
    const card =
      content === null
        ? nothing
        : this.#leaf("tour", tourCardPart, {
            content,
            take: view.start,
            next: view.next,
            dismiss: () =>
              leaveTourCard(
                this.#composed.get<TourCardElement>("tour") ?? null,
                focus.restore,
                view.state.status === "ended" ? view.close : view.skip,
              ),
          });
    return html`<div
      data-chrome="tour"
      data-side=${this.tourSide}
      data-crowded=${state.tourCrowded ? "true" : "false"}
      class=${styles.tour}
      ?inert=${state.tourHidden}
    >${card}</div>`;
  }

  /**
   * The bar of tool buttons. In the sheet layout it gives its place to an open
   * sheet and to the drawing toolbar (`data-covered`), which take the bottom
   * edge; it stays in the panel layout, under the search pill.
   */
  #bar(state: ChromeState): unknown {
    const { bar } = this;
    if (!bar) {
      return nothing;
    }
    return html`<div
      data-chrome="bar"
      data-covered=${this.#barCovered(state) ? "true" : "false"}
      data-crowded=${state.barCrowded ? "true" : "false"}
      class=${styles.bar}
      ?inert=${this.modal || state.barCrowded}
    >${this.#leaf("tool-bar", toolBarPart, bar)}</div>`;
  }

  /**
   * Gives focus up to the search field when the bar is about to go inert with
   * focus inside it, while focus is still there: the browser applies `inert`
   * after.
   */
  #releaseBarFocus(): void {
    if (this.state?.barCrowded !== true) {
      return;
    }
    const slot = this.querySelector('[data-chrome="bar"]');
    if (slot?.contains(slot.ownerDocument.activeElement)) {
      this.bar?.focus?.restore("search");
    }
  }

  #barCovered(state: ChromeState): boolean {
    return (
      state.layout === "sheet" &&
      (this.sheet?.open === true ||
        usedAs(this.bottomCentre ?? [], "draw") !== undefined ||
        usedAs(this.bottomCentre ?? [], "measure") !== undefined)
    );
  }

  /** Whether the bar has a row of the grid: along the bottom edge in the sheet layout, while it shows. */
  #barTakesRow(state: ChromeState): boolean {
    return (
      this.bar !== undefined &&
      state.layout === "sheet" &&
      !this.#barCovered(state)
    );
  }

  #endStack(): unknown {
    const { endStack } = this;
    return this.#slot(
      "end-stack",
      styles.endStack,
      endStack ? this.#leaf("end-stack", endStackPart, endStack) : nothing,
    );
  }

  /** The sheet, outside every inert group so it stays operable while the rest is inert. */
  #sheet(): unknown {
    const { sheet } = this;
    if (!sheet) {
      return nothing;
    }
    return this.#leaf("sheet", sheetPart, {
      ...sheet,
      words: this.#wordsOf(sheet.messages),
    });
  }

  /** The map's box, a `main` landmark or a plain element as the first render found, with nothing of the template's in it. */
  #background(): unknown {
    this.#landmark ??= this.mainLandmark;
    return this.#landmark
      ? html`<main class=${styles.background} ?inert=${this.modal}></main>`
      : html`<div class=${styles.background} ?inert=${this.modal}></div>`;
  }

  #mapKey(state: ChromeState): unknown {
    const { mapKey } = this;
    if (!mapKey) {
      return nothing;
    }
    return html`<div
      data-chrome="map-key"
      data-crowded=${state.mapKeyCrowded ? "true" : "false"}
      class=${styles.mapKey}
      ?inert=${this.modal || state.mapKeyCrowded}
    >${this.#leaf("map-key", mapKeyPart, mapKey)}</div>`;
  }

  #bottomStart(): unknown {
    const { bottomStart } = this;
    return this.#slot(
      "bottom-start",
      styles.bottomStart,
      bottomStart
        ? this.#leaf("readout", readoutPart, this.#readoutOf(bottomStart))
        : nothing,
    );
  }

  /** A banner, the measure toolbar, the lines that say what is being waited for and the draw toolbar, in that order, each in a place of its own so one that stays is not moved. */
  #bottomCentre(): unknown {
    const uses = this.bottomCentre;
    if (!uses) {
      return nothing;
    }
    const banner = usedAs(uses, "banner")?.banner;
    const measure = usedAs(uses, "measure");
    const identify = usedAs(uses, "identify");
    const locating = usedAs(uses, "locating");
    const draw = usedAs(uses, "draw");
    return this.#slot(
      "bottom-centre",
      styles.bottomCentre,
      html`${
        banner
          ? this.#leaf(`banner:${banner.key}`, statusMessagePart, banner.props)
          : nothing
      }${
        measure
          ? this.#leaf("measure", measureToolbarPart, measure.props)
          : nothing
      }${
        identify
          ? this.#leaf("identify", statusMessagePart, identify.props)
          : nothing
      }${
        locating
          ? this.#leaf("locating", statusMessagePart, locating.props)
          : nothing
      }${draw ? this.#leaf("draw", drawToolbarPart, draw.props) : nothing}`,
    );
  }

  #bottomEnd(): unknown {
    const { bottomEnd } = this;
    return this.#slot(
      "bottom-end",
      styles.bottomEnd,
      bottomEnd ? this.#leaf("credits", attributionPart, bottomEnd) : nothing,
    );
  }

  #root(): HTMLElement | null {
    return this.querySelector<HTMLElement>(":scope > [data-chrome-root]");
  }

  /** Registers each part's controls as focus targets once it has drawn, and lets them go when it goes. */
  #registerTargets(): void {
    const draw = this.bottomCentre?.find((use) => use.kind === "draw");
    this.#targetsOf(
      "search",
      this.topStart?.focus,
      this.#composed.get<SearchPillElement>("search"),
      (focus, pill) => focus.register("search", pill?.input ?? null),
    );
    this.#targetsOf(
      "tool-bar",
      this.bar?.focus,
      this.#composed.get<ToolBarElement>("tool-bar"),
      registerToolBarTargets,
    );
    this.#targetsOf(
      "end-stack",
      this.endStack?.focus,
      this.#composed.get<EndStackElement>("end-stack"),
      registerEndStackTargets,
    );
    this.#targetsOf(
      "draw",
      draw?.kind === "draw" ? draw.props.focus : undefined,
      this.#composed.get<DrawToolbarElement>("draw"),
      registerDrawToolbarTargets,
    );
  }

  #targetsOf<Element>(
    key: string,
    focus: FocusTargets | undefined,
    element: Element | undefined,
    register: (focus: FocusTargets, element: Element | null) => void,
  ): void {
    if (focus && element) {
      register(focus, element);
      this.#releases.set(key, () => register(focus, null));
      return;
    }
    this.#releases.get(key)?.();
    this.#releases.delete(key);
  }

  /** The tour card's announcement, focus and ring, once the card has drawn; its ring comes off when the card goes. */
  #runTourRules(): void {
    const { tour } = this;
    if (!tour) {
      this.#behaviour?.release();
      this.#behaviour = null;
      return;
    }
    const { tour: view } = tour;
    this.#behaviour?.afterPaint({
      state: view.state,
      step: view.step,
      focusRequest: view.focusRequest,
      hidden: tour.hidden,
      heading: this.#composed.get<TourCardElement>("tour")?.heading ?? null,
      messages: tour.messages,
      announce: tour.announce,
      welcomeAnnouncement: tour.welcome.announcement,
      reducedMotion: tour.reducedMotion,
      elementFor: tour.focus.element,
    });
  }

  /**
   * Tells the session what was drawn, in a fixed order: the
   * slots, `attach`, the layout, `drawn` with the state this render drew, the
   * sheet's modality and the presence of slots.
   */
  #tellSession(): void {
    const { session, state } = this;
    const root = this.#root();
    if (!session || !state || !root) {
      return;
    }
    this.#holdSlots(session, root);
    if (this.#detach === null) {
      this.#detach = session.attach(root);
      this.#measuredLayout = null;
    }
    if (this.#measuredLayout !== state.layout) {
      this.#measuredLayout = state.layout;
      // A new layout changes the grid, which can move slots without resizing
      // any of them, so nothing would report it.
      session.update();
    }
    session.drawn(state);
    if (this.#toldModal !== this.modal) {
      this.#toldModal = this.modal;
      session.setModal(this.modal);
    }
    this.#measurePresence(session);
  }

  /** Hands the session each slot that changed since the last time, and null once for one that is gone. */
  #holdSlots(session: ChromeSession, root: HTMLElement): void {
    for (const name of SLOTS) {
      const node = root.querySelector<HTMLElement>(
        `:scope > [data-chrome="${name}"]`,
      );
      if (node === (this.#slotNodes.get(name) ?? null)) {
        continue;
      }
      session.slotRef(name)(node);
      if (node) {
        this.#slotNodes.set(name, node);
      } else {
        this.#slotNodes.delete(name);
      }
    }
  }

  /** A slot that comes or goes can move another without resizing it, so measure once the page has updated. */
  #measurePresence(session: ChromeSession): void {
    const presence = SLOTS.map((name) =>
      this.#slotNodes.has(name) ? "+" : "-",
    ).join("");
    const changed = this.#presence !== null && this.#presence !== presence;
    this.#presence = presence;
    if (changed) {
      session.update();
    }
  }
}

let tag: string | undefined;

/** Defines the element once for this copy of the package, and names it. */
export function defineChrome(): string {
  tag ??= defineUnderFreeName("chrome", MapChromeElement);
  return tag;
}
