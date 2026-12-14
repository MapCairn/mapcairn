// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import {
  html,
  nothing,
  type PropertyDeclarations,
  type PropertyValues,
} from "lit";
import { refreshScrollEdges } from "../chrome/scrollEdges";
import { heldWhile } from "../lit/heldWhile";
import { CARET_DOWN_ICON, CARET_UP_ICON } from "../lit/icons.generated";
import { defineUnderFreeName, PrivateElement } from "../lit/PrivateElement";
import { iconTemplate } from "../ui/Icon/iconTemplate";
import { surface } from "../ui/Surface/Surface.css";
import { visuallyHidden } from "../ui/VisuallyHidden/VisuallyHidden.css";
import { hatchPrefix } from "./glyphGeometry";
import { glyphTemplate } from "./glyphTemplate";
import { layerKeyTemplate } from "./layerKeyTemplate";
import * as styles from "./MapKey.css";
import type { MapKeyBlockContent, MapKeyContent } from "./mapKeyContent";
import { mapKeyStart } from "./mapKeyStart";
import { watchOverflow } from "./watchOverflow";

const BODY_SELECTOR = '[data-testid="map-key-body"]';

/**
 * The key to the layers that are on, drawn as a private element: a panel named
 * "Map key" with one block for each layer that has a key, so a person can read
 * what the colours and shapes mean without opening the Layers section. It
 * minimises to a chip that shows a strip of glyphs and how many layers it
 * covers, and draws nothing while it has no content.
 *
 * It holds no copy: its parent hands it the words and rows (`mapKeyContent`),
 * the chrome's viewport, the host's choice of how it starts, if it made one,
 * and an id prefix that is unique on the page. Whether it is minimised is its
 * own state and nothing else reads it, so it lasts for the visit and not a
 * reload. It is decided once, when the key first appears with a measured
 * viewport, so turning a phone does not change it, and the person's own choice
 * replaces it from then on. A body that scrolls gets a tab stop and a name,
 * written straight to the node as its size changes (never bound in the
 * template), and the watch is let go while the key is minimised, when its
 * words change and when it leaves the page.
 */
export class MapKeyElement extends PrivateElement {
  static override properties: PropertyDeclarations = {
    content: { attribute: false },
    viewport: { attribute: false },
    defaultMinimised: { attribute: false },
    idPrefix: { attribute: false },
    chosen: { state: true },
    decided: { state: true },
  };

  /** What the key says, or null while no layer that is on has a key. */
  declare content: MapKeyContent | null;
  /** The chrome's measured size, which is empty until its first measurement. */
  declare viewport: { readonly width: number; readonly height: number };
  /** Whether the host chose to start it minimised, or undefined to let the screen decide. */
  declare defaultMinimised: boolean | undefined;
  /** The start of every id the key draws, unique on the page. */
  declare idPrefix: string;
  /** What the person chose, or null until they press the button. */
  declare chosen: boolean | null;
  /** What the start was decided to be, once it first appeared. */
  declare decided: boolean | null;

  readonly #overflow = heldWhile();

  constructor() {
    super();
    this.content = null;
    this.viewport = { width: 0, height: 0 };
    this.defaultMinimised = undefined;
    this.idPrefix = "";
    this.chosen = null;
    this.decided = null;
  }

  override connectedCallback(): void {
    super.connectedCallback();
    // A return to the page takes up again what leaving it let go of.
    this.requestUpdate();
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    this.#overflow.stop();
  }

  protected override willUpdate(): void {
    const start = mapKeyStart(this.defaultMinimised, this.viewport);
    if (this.content !== null && start.settled && this.decided === null) {
      this.decided = start.minimised;
    }
  }

  protected override render(): unknown {
    const { content } = this;
    if (content === null) {
      return nothing;
    }
    const minimised = this.#minimised();
    const prefix = hatchPrefix(this.idPrefix);
    return html`<section
      class="${surface({ variant: "floating", radius: minimised ? "pill" : "control" })} ${styles.panel}"
      aria-labelledby=${this.#headingId}
      data-minimised=${String(minimised)}
      data-testid="map-key"
    ><div class=${styles.header}><h2
      id=${this.#headingId}
      class=${minimised ? visuallyHidden : styles.heading}
    >${content.title}</h2><button
      type="button"
      class=${styles.toggle}
      aria-expanded=${String(!minimised)}
      aria-controls=${minimised ? nothing : this.#bodyId}
      aria-label=${content.toggleLabel}
      data-testid="map-key-toggle"
      @click=${this.#toggle}
    >${minimised ? this.#chip(content, prefix) : nothing}${iconTemplate({
      icon: minimised ? CARET_UP_ICON : CARET_DOWN_ICON,
    })}</button></div>${minimised ? nothing : this.#body(content, prefix)}</section>`;
  }

  /** Lit draws an element that has left the page too, which must start nothing. */
  protected override updated(changed: PropertyValues): void {
    if (!this.isConnected) {
      return;
    }
    const body = this.querySelector<HTMLElement>(BODY_SELECTOR);
    if (body === null || this.content === null) {
      this.#overflow.stop();
      return;
    }
    if (changed.has("content")) {
      this.#overflow.stop();
    }
    const { scrollingLabel } = this.content;
    this.#overflow.sync(body, () => {
      const stopOverflow = watchOverflow(body, (scrolls) => {
        markScrolling(body, scrolls, scrollingLabel);
        refreshScrollEdges(body);
      });
      const onScroll = () => refreshScrollEdges(body);
      body.addEventListener("scroll", onScroll, { passive: true });
      return () => {
        stopOverflow();
        body.removeEventListener("scroll", onScroll);
      };
    });
  }

  get #headingId(): string {
    return `${this.idPrefix}-heading`;
  }

  get #bodyId(): string {
    return `${this.idPrefix}-body`;
  }

  #minimised(): boolean {
    return (
      this.chosen ??
      this.decided ??
      mapKeyStart(this.defaultMinimised, this.viewport).minimised
    );
  }

  readonly #toggle = (): void => {
    this.chosen = !this.#minimised();
  };

  // The button's text is its visible label, so no space may come between its parts.
  #chip(content: MapKeyContent, prefix: string): unknown {
    return html`<span class=${styles.strip} aria-hidden="true">${content.strip.map(
      (spec, index) => glyphTemplate(spec, `${prefix}-strip-${index}`),
    )}</span><span class=${styles.chipText}>${content.chipText}</span>`;
  }

  #body(content: MapKeyContent, prefix: string): unknown {
    return html`<div class=${styles.bodyFrame}><section
      id=${this.#bodyId}
      class=${styles.body}
      data-testid="map-key-body"
    ><div class=${styles.blocks}>${content.blocks.map((block) => this.#block(block, prefix))}</div></section></div>`;
  }

  #block(block: MapKeyBlockContent, prefix: string): unknown {
    return html`<div
      class=${styles.block}
      data-testid=${`map-key-${block.id}`}
    ><h3 class=${styles.layerName}>${block.name}</h3>${
      block.when === null
        ? nothing
        : html`<p class=${styles.when}>${block.when}</p>`
    }${layerKeyTemplate({
      entries: block.entries,
      label: block.label,
      testId: `map-key-list-${block.id}`,
      patternPrefix: `${prefix}-${block.id}`,
      layout: "stacked",
    })}</div>`;
  }
}

/** A box that scrolls needs a tab stop, or a keyboard cannot scroll it, and a name to be one. */
function markScrolling(
  body: HTMLElement,
  scrolls: boolean,
  label: string,
): void {
  if (scrolls) {
    body.setAttribute("tabindex", "0");
    body.setAttribute("aria-label", label);
    return;
  }
  body.removeAttribute("tabindex");
  body.removeAttribute("aria-label");
}

let tag: string | undefined;

/** Defines the element once for this copy of the package, and names it. */
export function defineMapKey(): string {
  tag ??= defineUnderFreeName("map-key", MapKeyElement);
  return tag;
}
