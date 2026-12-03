// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import type { LocationFix, MapAdapter } from "@mapcairn/core";
import { useEffect } from "react";
import { showFix } from "./showFix";

/**
 * {@link showFix} for each new fix, for a React reader. Deletable once its
 * callers are not React.
 */
export function useShowFix(
  adapter: MapAdapter | null,
  fix: LocationFix | null,
): void {
  useEffect(() => showFix(adapter, fix), [adapter, fix]);
}
