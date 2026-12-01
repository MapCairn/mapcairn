// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import type { FocusTarget } from "@mapcairn/core";
import { html, nothing, type PropertyDeclarations } from "lit";
import { heldWhile } from "../../lit/heldWhile";
import {
  GEAR_ICON,
  GPS_FIX_ICON,
  MINUS_ICON,
  NAVIGATION_ARROW_ICON,
  PATH_ICON,
  PLUS_ICON,
  POLYGON_ICON,
  RULER_ICON,
  STACK_ICON,
} from "../../lit/icons.generated";
import { defineUnderFreeName, PrivateElement } from "../../lit/PrivateElement";
import { controlGroupTemplate } from "../../ui/ControlGroup/controlGroupTemplate";
import {
  type IconButtonTemplateOptions,
  iconButtonTemplate,
} from "../../ui/IconButton/iconButtonTemplate";
import { surface } from "../../ui/Surface/Surface.css";
import { refreshScrollEdges, watchScrollEdges } from "../scrollEdges";
import * as styles from "./EndStack.css";
import type { EndStackContent } from "./endStackContent";

/** A button of the stack, all of which are at the 48 px control size. */
function control(options: Omit<IconButtonTemplateOptions, "size">): unknown {
  return iconButtonTemplate({ ...options, size: "control" });
}

/**
 * The end stack, drawn as a private element: a landmark holding, top to bottom,
 * the compass (only while the map is rotated), the group of map controls (each
 * shown only while it is offered, and the group left out when none is) and the
 * group of zoom buttons.
 *
 * It holds no copy, reads no map and decides nothing: its parent hands it the
 * words (`endStackContent`), which controls are offered and their states,
 * whether the zoom group shows, and a callback for each press. The map's
 * bearing, which turns the compass, is written to the landmark as a CSS custom
 * property (with CSSOM, so no `style` attribute is rendered), and so is
 * `data-scroll-more`, which fades the end of the column that has more behind
 * it. The column and its groups are watched for that only while the element is
 * on the page.
 */
export class EndStackElement extends PrivateElement {
  static override properties: PropertyDeclarations = {
    content: { attribute: false },
    bearing: { attribute: false },
    hasMapOptions: { attribute: false },
    mapOptionsOpen: { attribute: false },
    mapOptionsControls: { attribute: false },
    hasMeasure: { attribute: false },
    measuring: { attribute: false },
    hasDirections: { attribute: false },
    directionsActive: { attribute: false },
    directionsControls: { attribute: false },
    hasDraw: { attribute: false },
    drawing: { attribute: false },
    hasLocate: { attribute: false },
    locating: { attribute: false },
    hasSettings: { attribute: false },
    settingsOpen: { attribute: false },
    settingsControls: { attribute: false },
    canZoomIn: { attribute: false },
    canZoomOut: { attribute: false },
    showZoom: { attribute: false },
    zoomYielded: { attribute: false },
  };

  /** Every word of the stack, or null before the parent has handed it over. */
  declare content: EndStackContent | null;
  /** The map's bearing in degrees clockwise from north. The compass shows while it is not zero. */
  declare bearing: number;
  /** Whether the Map options button is offered. */
  declare hasMapOptions: boolean;
  declare mapOptionsOpen: boolean;
  declare mapOptionsControls: string | undefined;
  declare hasMeasure: boolean;
  declare measuring: boolean;
  declare hasDirections: boolean;
  declare directionsActive: boolean;
  declare directionsControls: string | undefined;
  declare hasDraw: boolean;
  declare drawing: boolean;
  declare hasLocate: boolean;
  /** A location request is in progress, so presses of Locate me are ignored. */
  declare locating: boolean;
  declare hasSettings: boolean;
  declare settingsOpen: boolean;
  declare settingsControls: string | undefined;
  /** False at the maximum zoom, which disables Zoom in. */
  declare canZoomIn: boolean;
  /** False at the minimum zoom, which disables Zoom out. */
  declare canZoomOut: boolean;
  /** Whether the zoom group shows. */
  declare showZoom: boolean;
  /** Whether the zoom group is left out because the stack is too short for it. */
  declare zoomYielded: boolean;

  /** Called by the compass. */
  resetBearing: (() => void) | undefined = undefined;
  /** Called by Map options. */
  toggleMapOptions: (() => void) | undefined = undefined;
  /** Called by Measure. */
  toggleMeasure: (() => void) | undefined = undefined;
  /** Called by Directions. */
  toggleDirections: (() => void) | undefined = undefined;
  /** Called by Draw shapes. */
  toggleDraw: (() => void) | undefined = undefined;
  /** Called by Locate me, unless a request is in progress. */
  locate: (() => void) | undefined = undefined;
  /** Called by Settings. */
  toggleSettings: (() => void) | undefined = undefined;
  /** Called by Zoom in, unless the map is at its maximum zoom. */
  zoomIn: (() => void) | undefined = undefined;
  /** Called by Zoom out, unless the map is at its minimum zoom. */
  zoomOut: (() => void) | undefined = undefined;

  readonly #edgeWatch = heldWhile();

  constructor() {
    super();
    this.content = null;
    this.bearing = 0;
    this.hasMapOptions = false;
    this.mapOptionsOpen = false;
    this.mapOptionsControls = undefined;
    this.hasMeasure = false;
    this.measuring = false;
    this.hasDirections = false;
    this.directionsActive = false;
    this.directionsControls = undefined;
    this.hasDraw = false;
    this.drawing = false;
    this.hasLocate = false;
    this.locating = false;
    this.hasSettings = false;
    this.settingsOpen = false;
    this.settingsControls = undefined;
    this.canZoomIn = true;
    this.canZoomOut = true;
    this.showZoom = false;
    this.zoomYielded = false;
  }

  /**
   * The button focus returns to when the surface it opens closes, or null while
   * it is not drawn. It is the same node for as long as it is offered.
   */
  focusTargetButton(target: FocusTarget): HTMLElement | null {
    return this.querySelector<HTMLElement>(`[data-focus-target="${target}"]`);
  }

  override connectedCallback(): void {
    super.connectedCallback();
    // A return to the page takes up again what leaving it let go of.
    this.requestUpdate();
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    this.#edgeWatch.stop();
  }

  protected override render(): unknown {
    const { content } = this;
    if (content === null) {
      return nothing;
    }
    // A space between two tags is text of the page, so tags meet.
    return html`<section
      aria-label=${content.landmarkName}
      data-testid="end-stack"
      data-zoom-yielded=${String(this.zoomYielded)}
      class=${styles.stack}
    >${this.#compass(content)}${this.#mainControls(content)}${this.#zoomControls(content)}</section>`;
  }

  /** Lit draws an element that has left the page too, which must start nothing. */
  protected override updated(): void {
    const section = this.querySelector("section");
    if (!this.isConnected || section === null) {
      // A column drawn later is a new node, so the watch must not outlive this one.
      this.#edgeWatch.stop();
      return;
    }
    section.style.setProperty("--chrome-bearing", `${this.bearing}deg`);
    // A group that comes or goes is watched afresh, so its own size is followed.
    this.#edgeWatch.sync(
      [...section.children]
        .map((child) => child.getAttribute("data-chrome"))
        .join(),
      () => watchScrollEdges(section),
    );
    refreshScrollEdges(section);
  }

  #compass(content: EndStackContent): unknown {
    if (this.bearing === 0) {
      return nothing;
    }
    return html`<div
      class=${`${surface({ variant: "floating", radius: "control" })} ${styles.compassSurface}`}
      data-chrome="end-stack-compass"
    >${control({
      label: content.resetBearing,
      icon: NAVIGATION_ARROW_ICON,
      className: styles.compass,
      onClick: () => this.resetBearing?.(),
    })}</div>`;
  }

  #mainControls(content: EndStackContent): unknown {
    const offered = [
      this.hasMapOptions,
      this.hasMeasure,
      this.hasDirections,
      this.hasDraw,
      this.hasLocate,
      this.hasSettings,
    ];
    if (!offered.includes(true)) {
      return nothing;
    }
    return controlGroupTemplate({
      label: content.controls,
      chrome: "end-stack-controls",
      className: styles.group,
      buttons: html`${this.#mapOptionsButton(content)}${this.#measureButton(content)}${this.#directionsButton(content)}${this.#drawButton(content)}${this.#locateButton(content)}${this.#settingsButton(content)}`,
    });
  }

  #mapOptionsButton(content: EndStackContent): unknown {
    if (!this.hasMapOptions) {
      return nothing;
    }
    return control({
      label: content.mapOptions,
      icon: STACK_ICON,
      expanded: this.mapOptionsOpen,
      controls: this.mapOptionsControls,
      focusTarget: "map-options",
      onClick: () => this.toggleMapOptions?.(),
    });
  }

  #measureButton(content: EndStackContent): unknown {
    if (!this.hasMeasure) {
      return nothing;
    }
    return control({
      label: content.measure,
      icon: RULER_ICON,
      pressed: this.measuring,
      focusTarget: "measure",
      onClick: () => this.toggleMeasure?.(),
    });
  }

  #directionsButton(content: EndStackContent): unknown {
    if (!this.hasDirections) {
      return nothing;
    }
    return control({
      label: content.directions,
      icon: PATH_ICON,
      pressed: this.directionsActive,
      controls: this.directionsControls,
      focusTarget: "directions",
      onClick: () => this.toggleDirections?.(),
    });
  }

  #drawButton(content: EndStackContent): unknown {
    if (!this.hasDraw) {
      return nothing;
    }
    return control({
      label: content.draw,
      icon: POLYGON_ICON,
      pressed: this.drawing,
      focusTarget: "draw",
      onClick: () => this.toggleDraw?.(),
    });
  }

  #locateButton(content: EndStackContent): unknown {
    if (!this.hasLocate) {
      return nothing;
    }
    return control({
      label: content.locate,
      icon: GPS_FIX_ICON,
      busy: this.locating,
      onClick: () => this.locate?.(),
    });
  }

  #settingsButton(content: EndStackContent): unknown {
    if (!this.hasSettings) {
      return nothing;
    }
    return control({
      label: content.settings,
      icon: GEAR_ICON,
      expanded: this.settingsOpen,
      controls: this.settingsControls,
      focusTarget: "settings",
      onClick: () => this.toggleSettings?.(),
    });
  }

  #zoomControls(content: EndStackContent): unknown {
    if (!this.showZoom) {
      return nothing;
    }
    return controlGroupTemplate({
      label: content.zoomControls,
      chrome: "end-stack-zoom",
      className: styles.group,
      buttons: html`${control({
        label: content.zoomIn,
        icon: PLUS_ICON,
        disabled: !this.canZoomIn,
        onClick: () => this.zoomIn?.(),
      })}${control({
        label: content.zoomOut,
        icon: MINUS_ICON,
        disabled: !this.canZoomOut,
        onClick: () => this.zoomOut?.(),
      })}`,
    });
  }
}

let tag: string | undefined;

/** Defines the element once for this copy of the package, and names it. */
export function defineEndStack(): string {
  tag ??= defineUnderFreeName("end-stack", EndStackElement);
  return tag;
}
