// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { PANEL_MAX_HEIGHT_EXCLUSIVE } from "@mapcairn/core";
import { html, nothing, type PropertyDeclarations } from "lit";
import { repeat } from "lit/directives/repeat.js";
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
import type { SearchPillElement } from "../../tools/SearchPill/SearchPillElement";
import { defineSearchPill } from "../../tools/SearchPill/SearchPillElement";
import { searchPillPart } from "../../tools/SearchPill/searchPillPart";
import { defineStatusMessage } from "../../ui/StatusMessage/StatusMessageElement";
import { statusMessagePart } from "../../ui/StatusMessage/statusMessagePart";
import { attributionPart } from "../Attribution/attributionPart";
import { defineCredits } from "../Attribution/CreditsElement";
import { defineEndStack } from "../EndStack/EndStackElement";
import { endStackPart } from "../EndStack/endStackPart";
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
import { isLandscapeBox, isShortBox } from "./chromeBox";
import type { SlotName } from "./chromeMeasure";
import type { BottomCentreUse, ChromePartProps } from "./chromePart";
import type { ChromeSession, ChromeState } from "./chromeSession";
import * as styles from "./MapChrome.css";

/** The slots the session measures, in the order the element hands them over. */
const SLOTS: readonly SlotName[] = [
  "top-start",
  "bar",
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
  readout: defineReadout,
  search: defineSearchPill,
  sheet: defineSheet,
  status: defineStatusMessage,
  toolBar: defineToolBar,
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

/** The parts the chrome draws, each in a slot or as the sheet or the map's box. */
type ChromePartName =
  | "top-start"
  | "bar"
  | "end-stack"
  | "sheet"
  | "map"
  | "map-key"
  | "bottom-start"
  | "bottom-centre"
  | "bottom-end";

/**
 * The order the parts are in the DOM, which is the order Tab follows. Panel
 * layout: the left column from the top (search, the bar, the side panel), then
 * the end stack on the right.
 */
const PANEL_TAB_ORDER: readonly ChromePartName[] = [
  "top-start",
  "bar",
  "sheet",
  "end-stack",
  "map",
  "map-key",
  "bottom-start",
  "bottom-centre",
  "bottom-end",
];

/** The same for the sheet layout: from the top down, so the bar, the bottom edge, comes last. */
const SHEET_TAB_ORDER: readonly ChromePartName[] = [
  "top-start",
  "end-stack",
  "sheet",
  "map",
  "map-key",
  "bottom-start",
  "bottom-centre",
  "bottom-end",
  "bar",
];

/**
 * Everything floating over one map, drawn as a private element: the root the
 * session measures, the slots on its grid, the part of each slot as an element
 * of its own, and the box the map's region is lent.
 *
 * @remarks
 * - It draws one template. DOM order is the order Tab follows, and it follows
 *   the layout. Panel layout: top-start, the bar, the sheet (the side panel
 *   under them, on the left), then the end stack on the right. Sheet layout:
 *   top-start, the end stack, the sheet. Then, in both, the map's box (a `main`
 *   landmark or a plain `div`, chosen once, as the first render finds
 *   `mainLandmark`), the map key, bottom-start, bottom-centre and bottom-end,
 *   and in the sheet layout the bar last, because it is the bottom edge. Grid
 *   areas place every slot, so the order is free to follow reading. The host has
 *   no box of its own (`display: contents`).
 * - Each part is a private element it takes from {@link ComposedElements} under
 *   a key and configures with the part's own `configure`. Right after it has
 *   drawn (in `updated`) it has each of them render at once (`flush`), and then does what a part's wrapper does
 *   besides drawing: registers the focus targets.
 *   It does not await `updateComplete` for the parts: the session measures the
 *   slots in the same commit and the sheet publishes its edges in it, and
 *   `DESIGN.md` says why this one parent forces its children to render.
 * - It is the only writer of what the session is told it drew: the slots, then
 *   `attach`, then the layout, and `drawn` with the state it drew.
 *   A slot that comes or goes, and a new layout, are measured again.
 * - The map's box is the page's to fill: the template draws nothing in it, so
 *   what is put there (`backgroundBox`) is left alone as the element draws again.
 */
export class MapChromeElement extends PrivateElement {
  static override properties: PropertyDeclarations = {
    session: { attribute: false },
    state: { attribute: false },
    modal: { attribute: false },
    mainLandmark: { attribute: false },
    topStart: { attribute: false },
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
  declare topStart: ChromePartProps["topStart"];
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
  /** What lets go of the focus targets each part registered, by the part's key. */
  readonly #releases = new Map<string, () => void>();
  readonly #slotNodes = new Map<SlotName, HTMLElement>();
  /** The elements taken by this render, which `updated` has render at once. */
  #drawn: PrivateElement[] = [];
  #landmark: boolean | null = null;
  /** Whether the element has left the page since it was last in it. */
  #left = false;
  #detach: (() => void) | null = null;
  #measuredLayout: ChromeState["layout"] | null = null;
  #presence: string | null = null;

  constructor() {
    super();
    this.session = null;
    this.state = null;
    this.modal = false;
    this.mainLandmark = true;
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
    // A target must not outlive its element.
    for (const release of this.#releases.values()) {
      release();
    }
    this.#releases.clear();
  }

  protected override willUpdate(): void {
    this.#releaseFocusFrom("bar", this.state?.barCrowded, () =>
      this.bar?.focus?.restore("search"),
    );
    this.#releaseFocusFrom("end-stack", this.state?.endStackCrowded, () =>
      this.endStack?.focus.restore(null),
    );
  }

  protected override render(): unknown {
    const { state } = this;
    if (state === null) {
      return nothing;
    }
    this.#drawn = [];
    this.#composed.begin();
    const parts: Record<ChromePartName, unknown> = {
      "top-start": this.#topStart(),
      bar: this.#bar(state),
      "end-stack": this.#endStack(state),
      sheet: this.#sheet(),
      map: this.#background(),
      "map-key": this.#mapKey(state),
      "bottom-start": this.#bottomStart(),
      "bottom-centre": this.#bottomCentre(),
      "bottom-end": this.#bottomEnd(),
    };
    const order = state.layout === "panel" ? PANEL_TAB_ORDER : SHEET_TAB_ORDER;
    const drawn = html`<div
      data-chrome-root=""
      data-testid="map-chrome"
      data-layout=${state.layout}
      data-bar=${this.#barTakesRow(state) ? "true" : "false"}
      data-hide-bottom=${state.hideBottom ? "true" : "false"}
      data-short=${isShortBox(state) ? "true" : "false"}
      data-landscape=${isLandscapeBox(state) ? "true" : "false"}
      class=${styles.root}
    >${repeat(
      order,
      (name) => name,
      (name) => parts[name],
    )}</div>`;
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
   * Gives focus up (through `giveUp`) when a slot is about to go inert with
   * focus inside it, while focus is still there: the browser applies `inert`
   * after. The bar gives it to the search field, the end stack to the map.
   */
  #releaseFocusFrom(
    name: "bar" | "end-stack",
    crowded: boolean | undefined,
    giveUp: () => void,
  ): void {
    if (crowded !== true) {
      return;
    }
    const slot = this.querySelector(`[data-chrome="${name}"]`);
    if (slot?.contains(slot.ownerDocument.activeElement)) {
      giveUp();
    }
  }

  /**
   * Whether the bar gives its place to what is open: along the bottom edge, a
   * sheet or the drawing toolbar; on a short screen with the side panel, the
   * sheet, which needs the height the bar would take.
   */
  #barCovered(state: ChromeState): boolean {
    if (state.layout === "panel") {
      return (
        this.sheet?.open === true && state.height < PANEL_MAX_HEIGHT_EXCLUSIVE
      );
    }
    return (
      this.sheet?.open === true ||
      usedAs(this.bottomCentre ?? [], "draw") !== undefined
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

  #endStack(state: ChromeState): unknown {
    const { endStack } = this;
    if (!endStack) {
      return nothing;
    }
    return html`<div
      data-chrome="end-stack"
      data-crowded=${state.endStackCrowded ? "true" : "false"}
      class=${styles.endStack}
      ?inert=${this.modal || state.endStackCrowded}
    >${this.#leaf("end-stack", endStackPart, endStack)}</div>`;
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

  /** A banner, the lines that say what is being waited for and the draw toolbar, in that order, each in a place of its own so one that stays is not moved. */
  #bottomCentre(): unknown {
    const uses = this.bottomCentre;
    if (!uses) {
      return nothing;
    }
    const banner = usedAs(uses, "banner")?.banner;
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
