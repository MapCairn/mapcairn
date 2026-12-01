// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { clearsInlineEnd } from "@mapcairn/core";
import { CHROME_GAP_PX } from "../chromeSpacing";

/**
 * Whether the open credits popover starts a gap after the end edge of the
 * readout in bottom-start, so the two share no width and the popover need not
 * rise over the readout's height. It says so on the popover, as
 * `data-readout-clear`, which is true when the chrome has no readout. It
 * measures at once, before the popover is painted, and again whenever the
 * popover, the readout or the chrome changes size (the cursor coordinates widen
 * the readout as the pointer enters the map) and whenever the readout finishes
 * sliding sideways (the side panel opening or closing moves it with a transform
 * and no change of size).
 *
 * @returns How to stop watching. The attribute keeps what it last said.
 */
export function watchReadoutClear(popover: HTMLElement): () => void {
  const chrome = popover.closest("[data-chrome-root]");
  const readout =
    chrome?.querySelector<HTMLElement>('[data-chrome="bottom-start"]') ?? null;
  const measure = () => {
    const clear =
      readout === null ||
      clearsInlineEnd(
        readout.getBoundingClientRect(),
        popover.getBoundingClientRect(),
        CHROME_GAP_PX,
        getComputedStyle(popover).direction === "rtl" ? "rtl" : "ltr",
      );
    if (clear) {
      popover.setAttribute("data-readout-clear", "true");
    } else {
      popover.removeAttribute("data-readout-clear");
    }
  };
  measure();
  const onTransitionEnd = (event: Event) => {
    if (
      event.target === readout &&
      (event as TransitionEvent).propertyName === "transform"
    ) {
      measure();
    }
  };
  readout?.addEventListener("transitionend", onTransitionEnd);
  const observer =
    typeof ResizeObserver === "undefined" ? null : new ResizeObserver(measure);
  for (const element of [popover, chrome, readout]) {
    if (element) {
      observer?.observe(element);
    }
  }
  return () => {
    readout?.removeEventListener("transitionend", onTransitionEnd);
    observer?.disconnect();
  };
}

/** Whether the popover's content is taller than the room it has. */
export function wouldScroll(popover: HTMLElement): boolean {
  return popover.scrollHeight > popover.clientHeight;
}

/**
 * Calls `scrolls` when the popover's box changes and its content no longer
 * fits: `MapChrome` writes the popover's rise over a toolbar once it has seen
 * the popover open, and the popover's box shrinks with it.
 *
 * @returns How to stop watching.
 */
export function watchRoom(
  popover: HTMLElement,
  scrolls: () => void,
): () => void {
  if (typeof ResizeObserver === "undefined") {
    return () => {};
  }
  const observer = new ResizeObserver(() => {
    if (wouldScroll(popover)) {
      scrolls();
    }
  });
  observer.observe(popover);
  return () => {
    observer.disconnect();
  };
}

/**
 * Marks the popover `data-settled` once it has been on screen for a frame. Its
 * offset slides (see `Attribution.css`) only from then on, so the position it
 * takes when it opens, which the first measurement may still change before it
 * is painted, is never animated.
 *
 * @returns How to take the mark away, or to call it off.
 */
export function settleAfterAFrame(popover: HTMLElement): () => void {
  const frame = requestAnimationFrame(() => {
    popover.setAttribute("data-settled", "true");
  });
  return () => {
    cancelAnimationFrame(frame);
    popover.removeAttribute("data-settled");
  };
}
