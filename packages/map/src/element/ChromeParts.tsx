// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import type { ReactNode } from "react";
import { type MapContextValue, useMap } from "../host";
import type { MapBindingsInputs } from "./mapBindings";
import { useMapBindings } from "./useMapBindings";

/**
 * Hands a render function the map the map context holds, for the parts drawn
 * inside the map region that take the map's state as properties. It also
 * keeps the map's bindings (`useMapBindings`) while the engine is there. Put
 * it inside `MapView`.
 */
export function ChromeMap({
  bindings,
  children,
}: {
  /** What the layers session and the draw tool are connected to the engine with. */
  readonly bindings: MapBindingsInputs;
  readonly children: (map: MapContextValue) => ReactNode;
}) {
  const map = useMap();
  useMapBindings(map.adapter, bindings);
  return <>{children(map)}</>;
}
