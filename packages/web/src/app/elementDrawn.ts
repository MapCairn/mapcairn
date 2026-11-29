// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors

/** What marks the map region the element draws, whether it holds a map or the notice that it could not. */
const MAP_REGION_SELECTOR = "[data-map-host]";

/** Whether the element already holds its map region: the engine's, or the notice that stands in its place. */
export function hasMapRegion(element: HTMLElement): boolean {
  return element.querySelector(MAP_REGION_SELECTOR) !== null;
}

/**
 * Calls `onDrawn` once, as soon as the element comes to hold its map region.
 * It says nothing for a region that is already there: ask {@link hasMapRegion}
 * first.
 *
 * @remarks The element draws apart from the page's own renderer and has no
 *   event for this, so the page watches for the region. The callback runs in
 *   the observer's microtask, before the browser paints.
 * @returns The function that stops watching.
 */
export function whenDrawn(
  element: HTMLElement,
  onDrawn: () => void,
): () => void {
  const observer = new MutationObserver(() => {
    if (!hasMapRegion(element)) {
      return;
    }
    observer.disconnect();
    onDrawn();
  });
  observer.observe(element, { childList: true, subtree: true });
  return () => observer.disconnect();
}
