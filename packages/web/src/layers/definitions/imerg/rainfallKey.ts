// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import type { TileLayerDefinition } from "@mapcairn/core";

/**
 * The colour scale of the NASA GIBS IMERG precipitation rate, which both
 * rainfall layers draw. GIBS draws the colours and the key's swatches only
 * take the interface's own data palette, so each row names its colours in
 * words and has no swatch.
 */
export const RAINFALL_KEY: NonNullable<TileLayerDefinition["legend"]> = [
  { label: "layer.rainfall.key.1" },
  { label: "layer.rainfall.key.2" },
  { label: "layer.rainfall.key.3" },
  { label: "layer.rainfall.key.4" },
  { label: "layer.rainfall.key.5" },
  { label: "layer.rainfall.key.6" },
];
