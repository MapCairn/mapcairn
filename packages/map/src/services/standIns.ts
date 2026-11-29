// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import type { Services } from "@mapcairn/core";
import { createContext, useContext } from "react";

/**
 * The ports of a map's services that only stand in for one: they answer, and
 * nothing happens. The interface offers nothing that would reach one. Set by
 * the mount of an element whose defaults fill ports the page did not give;
 * empty everywhere else.
 */
export const StandInsContext = createContext<ReadonlySet<keyof Services>>(
  new Set(),
);

/** Whether any of the named ports only stands in for one. */
export function useAnyStandIn(...ports: readonly (keyof Services)[]): boolean {
  const standIns = useContext(StandInsContext);
  return ports.some((port) => standIns.has(port));
}
