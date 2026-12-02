// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import type { ChromeLayout } from "@mapcairn/core";
import { createContext, type ReactNode, useContext } from "react";

/** What {@link MapChrome} tells the surfaces and slots inside it. */
export interface ChromeLayoutValue {
  /** Bottom sheet on narrow, tall screens; side panel from 768px wide or under 500px tall. */
  readonly layout: ChromeLayout;
  /** The size of the chrome container, in CSS pixels. */
  readonly viewport: { readonly width: number; readonly height: number };
  /** The primary input is a fine pointer, so zoom buttons and keyboard help make sense by default. */
  readonly finePointer: boolean;
  /** The distance from inline-start to the open panel's far edge, in px. Null in the sheet layout or before measurement. */
  readonly panelEdge: number | null;
  /**
   * Distance from the map's bottom edge to the top of the visible map key.
   * Null while the key is absent or has given way.
   */
  readonly mapKeyClearance?: number | null;
  /**
   * The sheet publishes its current top edge (px from the top of the chrome
   * container) so the bottom slots can ride above it. Pass null when closed.
   */
  publishSheetTop(px: number | null): void;
}

/**
 * Where the chrome leaves the map free: its layout, its size and the open
 * panel's far edge. What the parts that keep clear of the sheet or the side
 * panel take, as a property, so they read no context.
 */
export type ChromeGeometry = Pick<
  ChromeLayoutValue,
  "layout" | "viewport" | "panelEdge"
>;

/** Used outside a `MapChrome`, for example in unit tests of a single component. */
const defaultValue: ChromeLayoutValue = {
  layout: "sheet",
  viewport: { width: 0, height: 0 },
  finePointer: true,
  panelEdge: null,
  publishSheetTop() {},
};

const ChromeLayoutContext = createContext<ChromeLayoutValue>(defaultValue);

/** Props for {@link ChromeLayoutProvider}. */
export interface ChromeLayoutProviderProps {
  /** The layout facts every chrome component below reads, measured by `MapChrome`. */
  readonly value: ChromeLayoutValue;
  /** The chrome that reads the layout. */
  readonly children: ReactNode;
}

/** Provides layout facts and the edge-publishing callbacks. Only `MapChrome` mounts this. */
export function ChromeLayoutProvider({
  value,
  children,
}: ChromeLayoutProviderProps) {
  return (
    <ChromeLayoutContext.Provider value={value}>
      {children}
    </ChromeLayoutContext.Provider>
  );
}

/**
 * Reads the chrome layout. Outside a `MapChrome` it returns a harmless default
 * (sheet layout, no-op publishers) so a component can be tested on its own.
 */
export function useChromeLayout(): ChromeLayoutValue {
  return useContext(ChromeLayoutContext);
}

/** Reads {@link ChromeGeometry} from the chrome layout, for a part that takes it as a property. */
export function useChromeGeometry(): ChromeGeometry {
  const { layout, viewport, panelEdge } = useChromeLayout();
  return { layout, viewport, panelEdge };
}
