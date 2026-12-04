// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import type {
  DirectionStop,
  LatLng,
  LayerFeature,
  MapAdapter,
  MapProjection,
  PixelPoint,
  ViewState,
} from "@mapcairn/core";
import { html, nothing, type PropertyDeclarations, svg } from "lit";
import type { SelectedEntry } from "../../layers/selectionResolve";
import {
  selectionHighlightsTemplate,
  selectionMarkerTemplate,
} from "../../layers/selectionTemplates";
import { defineUnderFreeName, PrivateElement } from "../../lit/PrivateElement";
import { directionsOverlayTemplate } from "../../tools/Directions/directionsOverlayTemplate";
import { type DrawScene, drawTemplate } from "./drawTemplates";
import { overlayPlacement } from "./geometry";
import * as styles from "./overlays.css";
import {
  accuracyTemplate,
  crosshairTemplate,
  measureTemplate,
  pinTemplate,
} from "./overlayTemplates";

/** What the tool overlays show, and the map they are placed on. */
export interface OverlayScene {
  /** The live map, which places every mark. */
  readonly map: MapAdapter;
  /** The current view, so a mark is placed again as the map moves. */
  readonly view: ViewState;
  /** The shape of the map: a globe hides the far side. */
  readonly projection: MapProjection;
  /** The feature whose card is open, ringed on the map, or null for none. */
  readonly selected: LayerFeature | null;
  /** The selected set, marked on the map, or null when the host keeps no selection. */
  readonly highlights: readonly SelectedEntry[] | null;
  /** The draw tool's shapes, handles and preview, or null when there are no shapes. */
  readonly drawn: DrawScene | null;
  /** The circle round a found location, or null for none. */
  readonly accuracy: {
    readonly center: LatLng;
    readonly accuracyMetres: number;
  } | null;
  /** The measuring tool's points, or null when it is not open. */
  readonly measure: {
    readonly points: readonly LatLng[];
    readonly mode: "distance" | "area";
    /** The point under the pointer. */
    readonly hover?: LatLng;
  } | null;
  /** The directions stops, and where the crosshair for the next one goes, or null for none. */
  readonly directions: {
    readonly stops: readonly DirectionStop[];
    readonly crosshairAt: PixelPoint | null;
  };
  /** Where the dropped pin's tip points, or null for no pin. */
  readonly pin: LatLng | null;
}

/**
 * The map overlays of the tools, drawn as a private element: one SVG over the
 * map, above the engine and below the chrome, hidden from assistive
 * technology and never taking pointer events. They are pictures of state that
 * the interface also gives in text (the pin's coordinates, the measured
 * distance, the location accuracy). The marks are placed through the map port,
 * so they follow the view, take the nearest copy of the world on a flat map
 * and leave out the far side of a globe. They stack in this order, the last on
 * top: the ring of the open card's feature, the selected set's marks, the
 * drawn shapes, the accuracy circle, the measurement, the directions, the pin.
 *
 * @remarks It names its marks and imports the directions and selection
 *   templates from `tools` and `layers`, so `layers` and `host/overlays` import
 *   each other (the selection templates use the overlay geometry; this element
 *   uses the templates). That is a stepping stone: the composition goes when
 *   the tools hand the element their own templates.
 */
export class OverlaysElement extends PrivateElement {
  static override properties: PropertyDeclarations = {
    scene: { attribute: false },
  };

  /** What to draw. Nothing is drawn before it is set. */
  declare scene: OverlayScene | undefined;

  override connectedCallback(): void {
    super.connectedCallback();
    this.setAttribute("aria-hidden", "true");
  }

  protected override render(): unknown {
    if (!this.scene) {
      return nothing;
    }
    const {
      map,
      view,
      projection,
      selected,
      highlights,
      drawn,
      accuracy,
      measure,
      directions,
      pin,
    } = this.scene;
    const placement = overlayPlacement(map, view, projection);
    return html`<svg class=${styles.canvas} aria-hidden="true" focusable="false">${
      selected ? selectionMarkerTemplate(map, selected) : nothing
    }${
      highlights
        ? selectionHighlightsTemplate(placement, map.getBounds(), highlights)
        : nothing
    }${drawn ? drawTemplate(placement, drawn, "draw-overlay") : nothing}${
      accuracy
        ? accuracyTemplate(
            placement,
            map.metresPerPixel(accuracy.center.lat),
            accuracy.center,
            accuracy.accuracyMetres,
            "accuracy-circle",
          )
        : nothing
    }${
      measure
        ? svg`${measureTemplate(placement, measure.points, measure.mode, measure.hover, "measure-overlay")}${crosshairTemplate(map.project(view.center), "centre-crosshair")}`
        : nothing
    }${directionsOverlayTemplate(placement, directions.stops, directions.crosshairAt, "directions-overlay")}${
      pin ? pinTemplate(placement, pin, "pin-marker") : nothing
    }</svg>`;
  }
}

let tag: string | undefined;

/** Defines the element once for this copy of the package, and names it. */
export function defineOverlays(): string {
  tag ??= defineUnderFreeName("overlays", OverlaysElement);
  return tag;
}
