// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import type { ReadingDirection } from "@mapcairn/core";
import { useState } from "react";
import type { ChromeGeometry } from "../../chrome/MapChrome";
import {
  createFreeCentreReader,
  type FreeCentre,
  type FreeCentreMap,
} from "./freeCentreTarget";

export type { FreeCentre, FreeCentreMap };

/**
 * The free centre of the map for a React reader ({@link createFreeCentreReader}).
 * Deletable once its callers are not React.
 */
export function useFreeCentre(
  geometry: ChromeGeometry,
  map: FreeCentreMap,
  direction: ReadingDirection,
): FreeCentre {
  const [reader] = useState(createFreeCentreReader);
  return reader.read(geometry, map, direction);
}
