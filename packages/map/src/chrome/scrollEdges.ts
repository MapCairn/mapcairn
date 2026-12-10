// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors

/** Whether a scroll container has more to scroll to, and in which direction. */
export type ScrollMore = "none" | "above" | "below" | "both";

/** How far from an edge counts as being at it, for fractional scroll positions. */
const EDGE_SLACK_PX = 1;

/** Reads what is left to scroll to in a scroll container. */
export type ScrollMoreReader = (element: HTMLElement) => ScrollMore;

/**
 * What is left to scroll to in `element`: `below` while the end is out of
 * sight, `above` once it has scrolled away from the start, `both` in between,
 * `none` when everything fits.
 *
 * @param element - The scroll container.
 * @param hiddenBelow - How much of the container's lower part is off screen, in
 *   pixels, as a bottom sheet's is at its lower detents. The end of the content
 *   is then the container's end less its own end padding (which holds that
 *   part), and it is in sight once the screen shows it. With 0 the end is the
 *   container's.
 */
export function scrollMoreOf(
  element: HTMLElement,
  hiddenBelow = 0,
): ScrollMore {
  const above = element.scrollTop > EDGE_SLACK_PX;
  const contentEnd =
    hiddenBelow > 0
      ? element.scrollHeight -
        Number.parseFloat(getComputedStyle(element).paddingBottom)
      : element.scrollHeight;
  const below =
    element.scrollTop + element.clientHeight - hiddenBelow <
    contentEnd - EDGE_SLACK_PX;
  if (above && below) {
    return "both";
  }
  if (above) {
    return "above";
  }
  return below ? "below" : "none";
}

/**
 * Sets `data-scroll-more` on a scroll container to what `read` says
 * ({@link scrollMoreOf} unless a caller knows better), so its style can fade
 * the edge that has more behind it (`scrollFade`) and a test can read it. It is
 * set directly on the element, not through state, because it changes on every
 * scroll.
 */
export function refreshScrollEdges(
  element: HTMLElement,
  read: ScrollMoreReader = scrollMoreOf,
): void {
  const state = read(element);
  if (element.dataset.scrollMore !== state) {
    element.dataset.scrollMore = state;
  }
}

/**
 * Keeps `data-scroll-more` current while `element` scrolls and while it or one
 * of its children resizes. Where there is no `ResizeObserver`, the scroll still
 * keeps it current. The caller refreshes it after its own draws.
 *
 * @param read - What reads the container, {@link scrollMoreOf} by default.
 * @returns A function that stops watching.
 */
export function watchScrollEdges(
  element: HTMLElement,
  read: ScrollMoreReader = scrollMoreOf,
): () => void {
  const update = () => refreshScrollEdges(element, read);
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
