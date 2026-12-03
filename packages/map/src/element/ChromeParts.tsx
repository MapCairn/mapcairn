// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import type { ReactNode } from "react";
import { type MapContextValue, useMap } from "../host";

/**
 * Hands a render function the map the map context holds, for the parts drawn
 * inside the map region that take the map's state as properties. Put it inside
 * `MapView`.
 */
export function ChromeMap({
  children,
}: {
  readonly children: (map: MapContextValue) => ReactNode;
}) {
  return <>{children(useMap())}</>;
}
