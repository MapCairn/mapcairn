// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { createLazyDefinition } from "./lazyDefinition";

/** The tag names this copy of the package defined its private elements under. */
export interface PrivateElementTags {
  readonly basemap: string;
  readonly catalogueStatus: string;
  readonly chrome: string;
  readonly credits: string;
  readonly directionsPanel: string;
  readonly directionsResult: string;
  readonly directionsStops: string;
  readonly dateTime: string;
  readonly draw: string;
  readonly endStack: string;
  readonly export: string;
  readonly featureCard: string;
  readonly featureChoices: string;
  readonly found: string;
  readonly help: string;
  readonly layerItem: string;
  readonly layerOrder: string;
  readonly layersSection: string;
  readonly mapKey: string;
  readonly overlays: string;
  readonly palette: string;
  readonly pin: string;
  readonly pinCard: string;
  readonly placeSearch: string;
  readonly readout: string;
  readonly saveFeatures: string;
  readonly search: string;
  readonly segmented: string;
  readonly settings: string;
  readonly shapes: string;
  readonly sheet: string;
  readonly sheetContent: string;
  readonly sheetTakeover: string;
  readonly slider: string;
  readonly status: string;
  readonly switch: string;
  readonly toolBar: string;
  readonly turnOffRow: string;
}

/**
 * The private elements of this copy of the package. Lit is loaded inside the
 * definition, never as this package is imported: its browser build extends
 * `HTMLElement` as it is evaluated, which a server bundle that takes the
 * `browser` condition cannot do. The mounted map (`createMountedMap`) loads them before it draws.
 */
export const privateElements = createLazyDefinition<PrivateElementTags>(
  async () => (await import("./elements")).definePrivateElements(),
);
