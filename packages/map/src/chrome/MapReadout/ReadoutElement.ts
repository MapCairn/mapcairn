// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { html, nothing, type PropertyDeclarations } from "lit";
import { CURSOR_READOUT_CHROME, isMapHost } from "../../host/pointerTargets";
import { heldWhile } from "../../lit/heldWhile";
import { defineUnderFreeName, PrivateElement } from "../../lit/PrivateElement";
import { isolateTemplate } from "../../ui/Isolate/isolateTemplate";
import { visuallyHidden } from "../../ui/VisuallyHidden/VisuallyHidden.css";
import * as styles from "./MapReadout.css";
import { watchKeyboardFocus } from "./mapKeyboardFocus";
import {
  type CoordinatesContent,
  type ReadoutContent,
  SCALE_BAR_MAX_WIDTH_PX,
  type ScaleContent,
  type ZoomContent,
} from "./readoutContent";
import { createScaleFade } from "./scaleFade";

// A space between two tags in these templates is text of the page, which a copy
// and a reading of the text carry. So tags meet, and lines break inside them.
function scaleTemplate({ label, spokenLabel }: ScaleContent): unknown {
  return html`<div
    role="img"
    aria-label=${spokenLabel}
    data-chrome="scale-bar"
    class=${styles.scaleBar}
  ><span>${isolateTemplate(label)}</span><div
    class=${styles.track}
    data-testid="scale-bar-track"
  ><span class=${styles.line}></span><span class=${styles.tickStart}></span><span class=${styles.tickEnd}></span></div></div>`;
}

// The line is inline text, so no space may come between its parts: a copy of it
// carries exactly what is written here.
function zoomTemplate({ shown, spoken }: ZoomContent): unknown {
  return html`<span data-testid="zoom-level" class=${styles.zoomLevel}><span aria-hidden="true" class=${styles.unselectable}>${isolateTemplate(shown)}</span><span class=${visuallyHidden}>${spoken}</span></span>`;
}

function coordinatesTemplate({ position, zoom }: CoordinatesContent): unknown {
  return html`<p data-chrome="cursor-coordinates" class=${styles.coordinates}>${
    position === null
      ? nothing
      : html`<span>${isolateTemplate(position, { figure: true })}</span>`
  }${zoom === null ? nothing : zoomTemplate(zoom)}</p>`;
}

/**
 * The bottom-start readout, drawn as a private element: a landmark that holds
 * the scale bar, an image named with the spoken scale, and the position and
 * zoom under it. The line is plain text and no live region, because the
 * settled zoom is already announced after each zoom.
 *
 * It holds no copy and measures nothing: its parent hands it the words and
 * figures (`readoutContent`), the zoom, the map's host and whether the person
 * asked for reduced motion. The bar fades about two seconds after the zoom last
 * changed and comes back on the next zoom, but never while the map has
 * keyboard focus or under reduced motion. Whether it is faded (`data-idle`) and
 * the width of its line (CSS custom properties, set with CSSOM so no `style`
 * attribute is rendered) are written straight to its nodes, never bound in the
 * template, so a timer or a focus change shows at once. Off the page it holds
 * no timer or listener.
 */
export class ReadoutElement extends PrivateElement {
  static override properties: PropertyDeclarations = {
    content: { attribute: false },
    zoom: { attribute: false },
    hostElement: { attribute: false },
    reducedMotion: { attribute: false },
  };

  /** What the readout shows, or null before the parent has handed it over. */
  declare content: ReadoutContent | null;
  /** The map's zoom level, which the bar's wait starts again for. */
  declare zoom: number;
  /** The element the map is drawn in, or null with no map. */
  declare hostElement: HTMLElement | null;
  declare reducedMotion: boolean;

  /**
   * Called when the pointer leaves the readout for anything but the map, so the
   * parent can clear the position the readout shows.
   */
  onCursorLeave: (() => void) | undefined = undefined;

  readonly #fade = createScaleFade(() => this.#showFade());
  readonly #focusWatch = heldWhile();
  #mapHasKeyboardFocus = false;

  constructor() {
    super();
    this.content = null;
    this.zoom = 0;
    this.hostElement = null;
    this.reducedMotion = false;
  }

  override connectedCallback(): void {
    super.connectedCallback();
    // A return to the page takes up again what leaving it let go of.
    this.requestUpdate();
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    this.#focusWatch.stop();
    this.#fade.dispose();
  }

  protected override render(): unknown {
    const { content } = this;
    if (content === null) {
      return nothing;
    }
    const { landmarkName, scale, coordinates } = content;
    return html`<section
      aria-label=${landmarkName}
      data-chrome=${CURSOR_READOUT_CHROME}
      data-testid="map-readout"
      class=${styles.readout}
      @pointerleave=${this.#onPointerLeave}
    >${scale === null ? nothing : scaleTemplate(scale)}${
      coordinates === null ? nothing : coordinatesTemplate(coordinates)
    }</section>`;
  }

  /** Lit draws an element that has left the page too, which must start nothing. */
  protected override updated(): void {
    if (!this.isConnected) {
      return;
    }
    this.#followMapFocus(this.hostElement);
    this.#updateFade();
    this.#sizeTrack();
  }

  #followMapFocus(host: HTMLElement | null): void {
    if (host === null) {
      this.#focusWatch.stop();
      return;
    }
    this.#focusWatch.sync(host, () => this.#watchFocus(host));
  }

  /** Letting go of a map forgets that focus was in it. */
  #watchFocus(host: HTMLElement): () => void {
    const stop = watchKeyboardFocus(host, (keyboardFocus) => {
      this.#mapHasKeyboardFocus = keyboardFocus;
      this.#updateFade();
    });
    return () => {
      stop();
      this.#mapHasKeyboardFocus = false;
    };
  }

  #updateFade(): void {
    this.#fade.update({
      canFade: !this.reducedMotion && !this.#mapHasKeyboardFocus,
      zoom: this.zoom,
    });
    this.#showFade();
  }

  #showFade(): void {
    this.querySelector('[data-chrome="scale-bar"]')?.setAttribute(
      "data-idle",
      String(this.#fade.idle),
    );
  }

  #sizeTrack(): void {
    const track = this.querySelector<HTMLElement>(
      '[data-testid="scale-bar-track"]',
    );
    const ratio = this.content?.scale?.ratio;
    if (track === null || ratio === undefined) {
      return;
    }
    track.style.setProperty("--scale-max", `${SCALE_BAR_MAX_WIDTH_PX}px`);
    track.style.setProperty("--scale-ratio", String(ratio));
  }

  #onPointerLeave(event: PointerEvent): void {
    if (!isMapHost(event.relatedTarget)) {
      this.onCursorLeave?.();
    }
  }
}

let tag: string | undefined;

/** Defines the element once for this copy of the package, and names it. */
export function defineReadout(): string {
  tag ??= defineUnderFreeName("readout", ReadoutElement);
  return tag;
}
