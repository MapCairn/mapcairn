// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useState,
} from "react";
import { useLatestRef } from "../hooks/useLatestRef";
import {
  createFocusTargets,
  type FocusName,
  type FocusTargets,
} from "./focusTargets";

export type { FocusName } from "./focusTargets";

const FocusRegistryContext = createContext<FocusTargets | null>(null);

/** Props for {@link FocusRegistryProvider}. */
export interface FocusRegistryProviderProps {
  /** Focuses the map region. Used when the control that opened a surface no longer exists. */
  readonly focusMap: () => void;
  /** The chrome whose controls register themselves. */
  readonly children: ReactNode;
}

/**
 * Gives the chrome below it one set of focus targets (`createFocusTargets`),
 * which remembers the controls that open surfaces so closing a surface can put
 * focus back on the one that opened it.
 */
export function FocusRegistryProvider({
  focusMap,
  children,
}: FocusRegistryProviderProps) {
  const focusMapRef = useLatestRef(focusMap);
  const [targets] = useState(() =>
    createFocusTargets(() => {
      focusMapRef.current();
    }),
  );
  return (
    <FocusRegistryContext.Provider value={targets}>
      {children}
    </FocusRegistryContext.Provider>
  );
}

function useRegistry(): FocusTargets {
  const value = useContext(FocusRegistryContext);
  if (!value) {
    throw new Error(
      "Focus registry hooks must be used inside a FocusRegistryProvider.",
    );
  }
  return value;
}

/**
 * Returns a callback that registers the control that opens a surface, so focus
 * can come back to it. It takes the control, or null to release the name, so it
 * works as a ref and with the node a private element drew.
 */
export function useFocusTarget(
  name: FocusName,
): (element: HTMLElement | null) => void {
  const { register } = useRegistry();
  return useCallback(
    (element: HTMLElement | null) => {
      register(name, element);
    },
    [register, name],
  );
}

/**
 * Returns `restore(name)`, which focuses the registered control, or the map
 * region when the name is null or the control is no longer in the document.
 */
export function useFocusReturn(): (name: FocusName | null) => void {
  return useRegistry().restore;
}

/**
 * Returns `element(name)`, the registered control in the document, or null.
 * Read-only: the first-visit tour uses it to ring the control a step names.
 */
export function useFocusElement(): (name: FocusName) => HTMLElement | null {
  return useRegistry().element;
}
