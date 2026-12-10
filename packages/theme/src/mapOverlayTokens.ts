// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { tokens } from "./tokens.css";

/**
 * The CSS variable references for everything the SDK draws over the map as
 * SVG: pin, drawn shapes, measure ink, selection, accuracy circle, halo,
 * loading indicator and tile-error banner. The route is not here: the map
 * engine draws it from the hex value of `mapRoute` and `mapRouteCasing`. Overlay components style from these alone, so they
 * look the same on every map engine and never import an engine's styles.
 *
 * Each colour shows over light and dark basemaps by clearing 3:1 itself, or
 * by its halo (which the pin, the lines and the accuracy outline all draw)
 * clearing 3:1 and the colour clearing 3:1 against the halo;
 * `contrast.test.ts` enforces it. The fills are translucent by design, so the
 * outline beside them carries the contrast.
 */
export const mapOverlayTokens = {
  /** The map element's colour before tiles load. */
  background: tokens.color.mapBackground,
  /** The space around the sphere when the map is drawn as a globe. */
  globeSpace: tokens.color.mapGlobeSpace,
  /** Dropped pin. */
  pin: tokens.color.mapPin,
  /** Outline that separates a pin or line from the map beneath. */
  halo: tokens.color.mapHalo,
  /**
   * A drawn shape's line, point and vertex edge: the magenta draw ink.
   *
   * @beta Added in 0.5.0.
   */
  drawLine: tokens.color.mapDrawLine,
  /**
   * A drawn area's fill.
   *
   * @beta Added in 0.5.0.
   */
  drawFill: tokens.color.mapDrawFill,
  /** The amber measure ink: the crosshair for the next point or stop. */
  measureLine: tokens.color.mapMeasureLine,
  /** A measured area's fill, in the measure ink. */
  measureFill: tokens.color.mapMeasureFill,
  /**
   * The ring, outline and check badge of a selected feature, in the SDK's blue.
   *
   * @beta Added in 0.5.0.
   */
  selection: tokens.color.mapSelection,
  /**
   * The tint inside a selected area.
   *
   * @beta Added in 0.5.0.
   */
  selectionFill: tokens.color.mapSelectionFill,
  /** Location accuracy circle outline. */
  accuracyStroke: tokens.color.mapAccuracy,
  /** Location accuracy circle fill. */
  accuracyFill: tokens.color.mapAccuracyFill,
  /** The moving arc of the tile-loading indicator. */
  loadingIndicator: tokens.color.mapPin,
  /** The track behind the loading indicator. */
  loadingTrack: tokens.color.mapHalo,
  /** Tile-error banner background. */
  tileErrorBackground: tokens.color.dangerTint,
  /** Tile-error banner text and icon. */
  tileErrorText: tokens.color.danger,
} as const;
