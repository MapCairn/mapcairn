// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import type { ChromeLayout, SheetDetent } from "@mapcairn/core";
import { CHROME_INSET_PX } from "../chromeSpacing";
import {
  type Measurements,
  measure,
  type SlotName,
  sameMeasurements,
} from "./chromeMeasure";
import {
  type BottomLifts,
  bottomEndRiseAt,
  type ChromeSettled,
  settleChrome,
} from "./chromeSettle";
import { chromeVars } from "./chromeVars";
import { applyMapKeyPlacement, placeMapKey } from "./mapKeyPlacement";

/**
 * A scroller inside a slot says it has more to scroll to by an attribute, and
 * its cue takes a row of its own as that changes. That resizes the slot from
 * inside a ResizeObserver callback of something deeper, which the observer
 * leaves to the next frame, so the slots that follow the resized one would lag
 * a frame behind it.
 */
const SCROLL_STATE = "data-scroll-more";

/** What changes in any slot that no change of size reports in the frame: a scroller's cue showing or going. */
const SCROLL_CHANGES: MutationObserverInit = {
  subtree: true,
  attributes: true,
  attributeFilter: [SCROLL_STATE],
};

/** What changes in the bottom-end slot that no change of size reports: the credits popover opening, moving or mounting. */
const POPOVER_CHANGES: MutationObserverInit = {
  subtree: true,
  childList: true,
  attributes: true,
  attributeFilter: [
    "hidden",
    "data-placement",
    "data-readout-clear",
    SCROLL_STATE,
  ],
};

/**
 * What changes in the search slot that no change of size reports: the results
 * hang from the pill and take no room in the sheet layout, so the slot keeps
 * its size as they open, close and fill.
 */
const SEARCH_CHANGES: MutationObserverInit = {
  subtree: true,
  childList: true,
  attributes: true,
  attributeFilter: ["hidden", SCROLL_STATE],
};

/** The slots that are watched for more than a scroller's cue, and what is watched in each. */
const WATCHED_CHANGES: ReadonlyMap<SlotName, MutationObserverInit> = new Map([
  ["bottom-end", POPOVER_CHANGES],
  ["top-start", SEARCH_CHANGES],
]);

/** What the session watches in a slot, for the changes that no change of size reports. */
function changesIn(name: SlotName): MutationObserverInit {
  return WATCHED_CHANGES.get(name) ?? SCROLL_CHANGES;
}

/** What the chrome tells whoever draws it, and the surfaces inside it. */
export interface ChromeState {
  /** Whether the container has been measured: before that the layout is the narrow-screen default. */
  readonly measured: boolean;
  readonly layout: ChromeLayout;
  /** The size of the container, in CSS pixels. */
  readonly width: number;
  readonly height: number;
  /** Whether the bottom slots hide, at the sheet's full detent. */
  readonly hideBottom: boolean;
  /** The far edge of the open side panel, or null. */
  readonly panelEdge: number | null;
  /** Whether the map key has too little room and gives way. */
  readonly mapKeyCrowded: boolean;
  /** Whether the end stack gives way to the sheet, which leaves it less room than one control. */
  readonly endStackCrowded: boolean;
  /** Whether the bar under the search pill gives way to the bottom row. */
  readonly barCrowded: boolean;
  /** Where the bottom-centre slot (the Draw toolbar and any status lines above it) starts, in px from the container's top, once it is lifted clear of the sheet, or null while it is empty. */
  readonly toolbarTop: number | null;
  /** The lower edge of what floats at the top start, in px from the container's top: the search pill, and the bar under it in the panel layout while no side panel is open. Null before the first measurement. */
  readonly topStartBottom: number | null;
  /** How far the end stack reaches in from the end edge, in px, or null before the first measurement or while it is empty. */
  readonly endStackEdge: number | null;
  /** The tallest the end stack may be, or null before the first measurement. */
  readonly endStackMaxHeight: number | null;
  /** The height the end stack's zoom group is judged by, or null before the first measurement. */
  readonly endStackZoomHeight: number | null;
}

/**
 * The layout of everything floating over the map, with no framework. It
 * measures the container and its slots, settles where each one rests, and
 * writes that to the container as custom properties (`chromeVars`) through
 * CSSOM, never a `style` attribute, because production CSP is `style-src
 * 'self'`. A reader that subscribes must call `drawn` with each state it
 * draws, or the properties that go with a state are never written.
 */
export interface ChromeSession {
  /** What the chrome has settled on. The same object until something changes. */
  getState(): ChromeState;
  /** Calls `listener` whenever the state changes, and returns how to stop. */
  subscribe(listener: () => void): () => void;
  /**
   * Starts measuring `root`, which holds the slots, and returns how to stop.
   * Where `ResizeObserver` is missing nothing is measured, and the layout stays
   * the narrow-screen default.
   */
  attach(root: HTMLElement): () => void;
  /**
   * A stable ref callback for a slot's element: a slot that appears later is
   * observed, and one that goes is measured again.
   */
  slotRef(name: SlotName): (element: HTMLElement | null) => void;
  /**
   * Measures now. The container's observer calls it, and so does a draw that
   * moves a slot without resizing any: a new layout, or a slot that comes or
   * goes.
   *
   * This is the only writer of the credits popover's rise
   * (`--chrome-bottom-end-rise`), so it lands in the same frame as the
   * readout's height.
   */
  update(): void;
  /**
   * Says the reader has drawn `state`, which must be the object `getState()`
   * returned: it is compared by identity. Every property a settling writes
   * (the width, the search pill's edge, the end stack's cap and width, the
   * bottom-end rooms, and the bottom row's lift and shift) waits until the
   * reader has drawn the state it goes with, so a frame never shows them
   * beside the layout, the hidden bottom row or a crowded slot of the state
   * before. A change that leaves the drawn state as it is, such as the search
   * pill's edge, is written at once, and so is every change while no one
   * listens. A reader that subscribes must call this, or those properties are
   * never written.
   */
  drawn(state: ChromeState): void;
  /** The sheet's top edge in px from the container's top, or null when closed. */
  publishSheetTop(px: number | null): void;
  /**
   * The sheet's top edge on one frame of a drag. It settles and writes what
   * follows, but does not measure the layout again, which would force a layout
   * on every frame. The `publishSheetTop` that ends the drag measures if a lift
   * then differs from the one last measured; a drag that ends where it began
   * (a cancel, a tap, a snap back) measures nothing, as measurements ignore
   * transforms.
   */
  publishSheetDrag(px: number): void;
  /** The sheet's detent while open in the sheet layout, else null. */
  publishSheetDetent(detent: SheetDetent | null): void;
  /** The side panel's far edge in px from the container's left, or null. */
  publishPanelEdge(px: number | null): void;
}

function sameState(a: ChromeState, b: ChromeState): boolean {
  return (Object.keys(b) as (keyof ChromeState)[]).every(
    (key) => a[key] === b[key],
  );
}

class Session implements ChromeSession {
  readonly #listeners = new Set<() => void>();
  readonly #slots = new Map<SlotName, HTMLElement>();
  readonly #refs = new Map<SlotName, (element: HTMLElement | null) => void>();
  #root: HTMLElement | null = null;
  #observer: ResizeObserver | null = null;
  #contentChanges: MutationObserver | null = null;
  #measurements: Measurements | null = null;
  #sheetTop: number | null = null;
  /** Whether the last top came from a frame of a drag, which did not measure again. */
  #dragged = false;
  #sheetDetent: SheetDetent | null = null;
  #panelEdge: number | null = null;
  // The sideways shift the bottom-start slot is about to rest at, which the
  // measurement needs to tell whether a toolbar would cover the slot.
  #startShiftX = 0;
  // The lifts of the bottom slots the last settling chose, which the measuring
  // callback needs to write the popover's rise.
  #lifts: BottomLifts = { start: 0, end: 0 };
  /** Whether the bar has given way, so the key is placed under the search pill alone. */
  #barYields = false;
  #settled: ChromeSettled;
  #state: ChromeState;
  // The state the reader has drawn.
  #drawn: ChromeState;

  constructor() {
    this.#settled = this.#settle();
    this.#state = this.#stateOf(this.#settled);
    this.#drawn = this.#state;
  }

  getState = (): ChromeState => this.#state;

  subscribe = (listener: () => void): (() => void) => {
    this.#listeners.add(listener);
    return () => {
      this.#listeners.delete(listener);
    };
  };

  attach = (root: HTMLElement): (() => void) => {
    this.#root = root;
    if (typeof ResizeObserver === "undefined") {
      return () => {
        this.#root = null;
      };
    }
    const observer = new ResizeObserver(this.update);
    this.#observer = observer;
    observer.observe(root);
    for (const element of this.#slots.values()) {
      observer.observe(element);
    }
    // The credits popover opens, closes and moves beside the end stack by
    // attribute, the search results open and fill without taking room, and a
    // scroller's cue takes a row as it shows: none of them is a change of size
    // that the observer above would report in the frame.
    const contentChanges = new MutationObserver(this.update);
    this.#contentChanges = contentChanges;
    for (const [name, slot] of this.#slots) {
      contentChanges.observe(slot, changesIn(name));
    }
    this.update();
    return () => {
      observer.disconnect();
      contentChanges.disconnect();
      this.#contentChanges = null;
      this.#observer = null;
      this.#root = null;
    };
  };

  slotRef = (name: SlotName): ((element: HTMLElement | null) => void) => {
    let ref = this.#refs.get(name);
    if (!ref) {
      ref = (element) => {
        this.#holdSlot(name, element);
      };
      this.#refs.set(name, ref);
    }
    return ref;
  };

  update = (): void => {
    const root = this.#root;
    if (!root || !this.#observer) {
      return;
    }
    const next = measure(root, this.#slots, this.#startShiftX);
    // A container with no size has not been laid out (or is hidden); its
    // zero height would otherwise pick the panel layout.
    if (next.width === 0 && next.height === 0) {
      return;
    }
    // Written here, in the observer's own callback, and not from a settling
    // that follows: the observer runs before the frame paints, so the bottom
    // row rises with the slot it clears in the frame that slot changes size.
    root.style.setProperty(
      chromeVars.bottomStartRaise,
      `${next.bottomStartRaise}px`,
    );
    root.style.setProperty(
      chromeVars.bottomEndRaise,
      `${next.bottomEndRaise}px`,
    );
    root.style.setProperty(chromeVars.mapKeyRaise, `${next.mapKeyRaise}px`);
    // The popover's rise follows the readout's height in the same frame, at
    // the lifts the last settling chose (a new lift measures again). This is
    // its only writer.
    root.style.setProperty(
      chromeVars.bottomEndRise,
      `${bottomEndRiseAt(next, this.#lifts)}px`,
    );
    root.style.setProperty(
      chromeVars.popoverCentreRise,
      `${next.popoverCentreRise}px`,
    );
    const popover = root.querySelector<HTMLElement>(
      '[data-chrome="attribution-popover"]',
    );
    if (popover) {
      this.#observer.observe(popover);
    }
    applyMapKeyPlacement(
      root,
      placeMapKey(
        this.#barYields ? { ...next, topStartBottom: next.searchBottom } : next,
        0,
      ),
    );
    if (!sameMeasurements(this.#measurements, next)) {
      this.#measurements = next;
    }
    this.#settleAndPublish();
  };

  drawn = (state: ChromeState): void => {
    this.#drawn = state;
    this.#writeVarsOnceDrawn();
  };

  publishSheetTop = (px: number | null): void => {
    if (this.#sheetTop === px && !this.#dragged) {
      return;
    }
    this.#dragged = false;
    this.#sheetTop = px;
    this.#settleAndPublish();
  };

  publishSheetDrag = (px: number): void => {
    if (this.#sheetTop === px) {
      return;
    }
    this.#dragged = true;
    this.#sheetTop = px;
    this.#publishSettled();
  };

  publishSheetDetent = (detent: SheetDetent | null): void => {
    if (this.#sheetDetent === detent) {
      return;
    }
    this.#sheetDetent = detent;
    this.#settleAndPublish();
  };

  publishPanelEdge = (px: number | null): void => {
    if (this.#panelEdge === px) {
      return;
    }
    this.#panelEdge = px;
    this.#settleAndPublish();
  };

  /** Observes a slot that appears, and measures again when one goes. */
  #holdSlot(name: SlotName, element: HTMLElement | null): void {
    const previous = this.#slots.get(name);
    if (element) {
      this.#slots.set(name, element);
      this.#observer?.observe(element);
      this.#contentChanges?.observe(element, changesIn(name));
      return;
    }
    if (previous) {
      this.#observer?.unobserve(previous);
    }
    this.#slots.delete(name);
    this.update();
  }

  #settle(): ChromeSettled {
    return settleChrome({
      measurements: this.#measurements,
      sheetTop: this.#sheetTop,
      sheetDetent: this.#sheetDetent,
      panelEdge: this.#panelEdge,
    });
  }

  /** The bar sits under the search pill, and an open side panel starts below it, so only without a panel is the bar in the way of a fit. */
  #topStartBottom(): number | null {
    const measured = this.#measurements;
    if (measured === null) {
      return null;
    }
    return this.#panelEdge === null
      ? measured.topStartBottom
      : measured.searchBottom;
  }

  #endStackEdge(): number | null {
    const width = this.#measurements?.endStackWidth ?? 0;
    return width > 0 ? width + CHROME_INSET_PX : null;
  }

  #stateOf(settled: ChromeSettled): ChromeState {
    return {
      measured: this.#measurements !== null,
      layout: settled.layout,
      width: settled.width,
      height: settled.height,
      hideBottom: settled.hideBottom,
      panelEdge: this.#panelEdge,
      mapKeyCrowded: settled.mapKeyCrowded,
      endStackCrowded: settled.endStackCrowded,
      barCrowded: settled.barCrowded,
      toolbarTop: settled.centreTop,
      topStartBottom: this.#topStartBottom(),
      endStackEdge: this.#endStackEdge(),
      endStackMaxHeight: settled.room?.endStackMaxHeight ?? null,
      endStackZoomHeight: settled.endStackZoomHeight,
    };
  }

  /**
   * Settles from the last measurement and what the surfaces published, writes
   * the properties that follow, tells listeners, and measures again when a
   * lift, the bar's yielding or the readout's shift has moved something no
   * observer would report.
   */
  #settleAndPublish(): void {
    const settled = this.#publishSettled();
    const liftMoved =
      this.#lifts.start !== settled.lifts.start ||
      this.#lifts.end !== settled.lifts.end;
    const barMoved = this.#barYields !== settled.barCrowded;
    const shiftMoved =
      this.#measurements !== null && this.#startShiftX !== settled.startShiftX;
    if (!liftMoved && !barMoved && !shiftMoved) {
      return;
    }
    this.#lifts = settled.lifts;
    this.#barYields = settled.barCrowded;
    if (this.#measurements !== null) {
      this.#startShiftX = settled.startShiftX;
    }
    this.update();
  }

  /** Settles from the last measurement, tells listeners of a new state and writes the properties that follow. */
  #publishSettled(): ChromeSettled {
    const settled = this.#settle();
    this.#settled = settled;
    const next = this.#stateOf(settled);
    if (!sameState(this.#state, next)) {
      this.#state = next;
      for (const listener of [...this.#listeners]) {
        listener();
      }
    }
    this.#writeVarsOnceDrawn();
    return settled;
  }

  /** Writes the last settling's properties once its state is the one drawn, or at once while no one listens. */
  #writeVarsOnceDrawn(): void {
    if (this.#listeners.size > 0 && this.#drawn !== this.#state) {
      return;
    }
    this.#writeVars(this.#settled);
  }

  /** Writes what slots and surfaces read, once there is a measurement. */
  #writeVars(settled: ChromeSettled): void {
    const root = this.#root;
    const measurements = this.#measurements;
    if (!root || !measurements || !settled.room) {
      return;
    }
    const set = (name: string, px: number) => {
      root.style.setProperty(name, `${px}px`);
    };
    set(chromeVars.width, measurements.width);
    set(chromeVars.height, measurements.height);
    set(chromeVars.topStartBottom, measurements.topStartBottom);
    set(chromeVars.endStackMaxHeight, settled.room.endStackMaxHeight);
    set(chromeVars.endStackWidth, measurements.endStackWidth);
    set(chromeVars.bottomEndRoom, settled.room.bottomEndRoom);
    set(chromeVars.bottomEndBesideRoom, settled.room.bottomEndBesideRoom);
    set(chromeVars.bottomEndBesideBarRoom, settled.room.bottomEndBesideBarRoom);
    set(chromeVars.bottomLift, settled.bottomLift);
    set(chromeVars.bottomStartX, settled.startShiftX);
  }
}

/**
 * Makes a chrome session, which measures nothing until it is attached.
 */
export function createChromeSession(): ChromeSession {
  return new Session();
}
