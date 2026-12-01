// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors

/** Whether a scroll container has more to scroll to, and in which direction. */
export type ScrollMore = "none" | "above" | "below" | "both";

/** How far from an edge counts as being at it, for fractional scroll positions. */
const EDGE_SLACK_PX = 1;

/**
 * What is left to scroll to in `element`: `below` while the end is out of
 * sight, `above` once it has scrolled away from the start, `both` in between,
 * `none` when everything fits.
 */
export function scrollMoreOf(element: HTMLElement): ScrollMore {
  const above = element.scrollTop > EDGE_SLACK_PX;
  const below =
    element.scrollTop + element.clientHeight <
    element.scrollHeight - EDGE_SLACK_PX;
  if (above && below) {
    return "both";
  }
  if (above) {
    return "above";
  }
  return below ? "below" : "none";
}

/**
 * Sets `data-scroll-more` on a scroll container to {@link scrollMoreOf}, so its
 * style can fade the edge that has more behind it (`scrollFade`) and a test can
 * read it. It is set directly on the element, not through state, because it
 * changes on every scroll.
 */
export function refreshScrollEdges(element: HTMLElement): void {
  element.dataset.scrollMore = scrollMoreOf(element);
}

/**
 * Keeps `data-scroll-more` current while `element` scrolls and while it or one
 * of its children resizes. Where there is no `ResizeObserver`, the scroll still
 * keeps it current. The caller refreshes it after its own draws.
 *
 * @returns A function that stops watching.
 */
export function watchScrollEdges(element: HTMLElement): () => void {
  const update = () => refreshScrollEdges(element);
  element.addEventListener("scroll", update, { passive: true });
  if (typeof ResizeObserver === "undefined") {
    return () => element.removeEventListener("scroll", update);
  }
  const observer = new ResizeObserver(update);
  observer.observe(element);
  for (const child of element.children) {
    observer.observe(child);
  }
  return () => {
    element.removeEventListener("scroll", update);
    observer.disconnect();
  };
}
