// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import type { MapContextValue } from "../host/mapContextValue";
import type { MapEngineState } from "../host/mapEngineSession";

/** The parts of the engine's state that a pan or a zoom changes: the view and what follows from its zoom. */
const FOLLOWS_THE_VIEW: ReadonlySet<string> = new Set([
  "view",
  "canZoomIn",
  "canZoomOut",
]);

/**
 * Whether the engine's state differs from what was last drawn in nothing but
 * the view. Every other key must be the same value, so a key added to the
 * state later takes the full draw until it is named above.
 */
export function onlyTheViewDiffers(
  drawn: MapContextValue,
  engine: MapEngineState,
): boolean {
  return (Object.keys(engine) as (keyof MapEngineState)[]).every(
    (key) => FOLLOWS_THE_VIEW.has(key) || Object.is(drawn[key], engine[key]),
  );
}
