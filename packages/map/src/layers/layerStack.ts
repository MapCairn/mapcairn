// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import {
  isFeedLayer,
  isHeatmapLayer,
  isShapeStyle,
  isVectorTileLayer,
  type LayerDefinition,
} from "@mapcairn/core";
import type { DataLayerState } from "./layerTypes";

/**
 * Where a kind of layer goes when it is turned on, lowest first: tiles, vector
 * tiles, polygons and lines, the affected area of a feature, heatmaps, then
 * points. It decides only where a new layer is put, never where an existing one
 * may be moved to, and a link may stack layers in any order.
 */
export const BAND_RANKS = {
  tiles: 0,
  vector: 1,
  shapes: 2,
  detail: 3,
  heatmap: 4,
  points: 5,
} as const;

/** The rank of a layer's band, lowest first (see `BAND_RANKS`). */
export function bandRank(definition: LayerDefinition): number {
  if (isHeatmapLayer(definition)) {
    return BAND_RANKS.heatmap;
  }
  if (isVectorTileLayer(definition)) {
    return BAND_RANKS.vector;
  }
  if (isFeedLayer(definition)) {
    return isShapeStyle(definition.style)
      ? BAND_RANKS.shapes
      : BAND_RANKS.points;
  }
  return BAND_RANKS.tiles;
}

/**
 * The place in a stack for a layer of `rank`: just above the topmost layer of
 * that rank or a lower one, whatever order the stack is in, or the bottom when
 * every layer is of a higher rank. `ranks` is the rank of each layer in the
 * stack, bottom first.
 */
export function topOfBand(ranks: readonly number[], rank: number): number {
  return ranks.reduce(
    (at, other, index) => (other <= rank ? index + 1 : at),
    0,
  );
}

/**
 * The stack with `definition` added at the top of its band, so turning a layer
 * on changes nothing about how the others look. An id the catalogue does not
 * have is not counted.
 */
export function insertAtTopOfBand(
  stack: readonly string[],
  definition: LayerDefinition,
  known: ReadonlyMap<string, LayerDefinition>,
): string[] {
  const ranks = stack.map((id) => {
    const other = known.get(id);
    return other ? bandRank(other) : Number.POSITIVE_INFINITY;
  });
  const at = topOfBand(ranks, bandRank(definition));
  return [...stack.slice(0, at), definition.id, ...stack.slice(at)];
}

/**
 * The layers that are on, in the order of the stack, bottom first. An id of
 * the stack that is not a listed layer, or is off, is left out.
 */
export function inStackOrder(
  states: readonly DataLayerState[],
  stack: readonly string[],
): DataLayerState[] {
  const byId = new Map(states.map((state) => [state.definition.id, state]));
  return stack.flatMap((id) => {
    const state = byId.get(id);
    return state?.enabled ? [state] : [];
  });
}

/** Which way a layer moves on the map: `up` is towards the top, which is later in the stack. */
export type MoveDirection = "up" | "down";

/**
 * The stack with `id` one place nearer the top (`up`) or the bottom (`down`),
 * or null when it is already at that end or is not in the stack, so nothing
 * changes and nothing is said.
 */
export function moveInStack(
  stack: readonly string[],
  id: string,
  direction: MoveDirection,
): string[] | null {
  const from = stack.indexOf(id);
  const to = direction === "up" ? from + 1 : from - 1;
  if (from < 0 || to < 0 || to >= stack.length) {
    return null;
  }
  const next = [...stack];
  next.splice(from, 1);
  next.splice(to, 0, id);
  return next;
}
