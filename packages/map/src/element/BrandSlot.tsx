// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import {
  type ReactNode,
  useLayoutEffect,
  useRef,
  useSyncExternalStore,
} from "react";
import { container, slot } from "./BrandSlot.css";

/** Calls `notify` whenever the node's children change, and returns the function that stops. */
function watchChildren(node: HTMLElement, notify: () => void): () => void {
  const observer = new MutationObserver(notify);
  observer.observe(node, { childList: true });
  return () => observer.disconnect();
}

/**
 * Whether the host has put anything in the node. A row with nothing in it
 * would still take its padding, so the sheet draws one only while this holds.
 */
function useHasContent(node: HTMLElement | undefined): boolean {
  return useSyncExternalStore(
    (notify) => (node ? watchChildren(node, notify) : () => {}),
    () => node !== undefined && node.childNodes.length > 0,
    () => false,
  );
}

/**
 * The sheet's brand: the slot with the element's container, or nothing while
 * the host has put nothing in it, so no empty row is drawn.
 */
export function useBrandRow(node: HTMLElement | undefined): ReactNode {
  const hasContent = useHasContent(node);
  return node && hasContent ? <BrandSlot node={node} /> : undefined;
}

/** What {@link BrandSlot} draws. */
export interface BrandSlotProps {
  /** The element's own container, which the host fills. */
  readonly node: HTMLElement;
}

/**
 * Puts the element's brand container into the sheet's brand row. The container
 * is the element's and outlives this map, so a redraw moves it again and a
 * destroy leaves what the host put in it where it was. The row is `aria-hidden`
 * and `inert`: the brand is decoration, so nothing in it can take focus.
 */
export function BrandSlot({ node }: BrandSlotProps) {
  const holder = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const parent = holder.current;
    node.classList.add(container);
    parent?.append(node);
    return () => {
      node.classList.remove(container);
      if (node.parentElement === parent) {
        node.remove();
      }
    };
  }, [node]);
  return <div ref={holder} className={slot} inert />;
}
