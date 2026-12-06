// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { visuallyHidden } from "../VisuallyHidden/VisuallyHidden.css";
import type { LiveAnnouncer } from "./liveAnnouncer";

/** The two regions drawn for an announcer. */
export interface LiveRegions {
  /** The visually hidden polite `status` region. */
  readonly polite: HTMLElement;
  /** The visually hidden assertive `alert` region. */
  readonly assertive: HTMLElement;
  /** Stops following the announcer and takes both regions out of the page. */
  readonly destroy: () => void;
}

function region(
  role: "status" | "alert",
  live: "polite" | "assertive",
  testId: string,
): HTMLElement {
  const node = document.createElement("div");
  node.className = visuallyHidden;
  node.setAttribute("role", role);
  node.setAttribute("aria-live", live);
  node.setAttribute("aria-atomic", "true");
  node.dataset.testid = testId;
  return node;
}

/**
 * Draws the two live regions of an announcer that something else made and
 * keeps, at the end of `parent`, and keeps their text in step with it. Nothing
 * else in the app may create a live region except `StatusMessage`, which is a
 * visible message, and the command palette's dialog, which draws a pair of its
 * own because the page behind a modal is inert. Whoever made the announcer
 * disposes it.
 *
 * @param live The announcer whose two regions are drawn.
 * @param parent Where the regions are appended.
 */
export function createLiveRegions(
  live: LiveAnnouncer,
  parent: HTMLElement,
): LiveRegions {
  const polite = region("status", "polite", "live-region-polite");
  const assertive = region("alert", "assertive", "live-region-assertive");
  // Only a region whose text changed is written, so the other is not read again.
  const write = (node: HTMLElement, text: string) => {
    if (node.textContent !== text) {
      node.textContent = text;
    }
  };
  const show = () => {
    const texts = live.getTexts();
    write(polite, texts.polite);
    write(assertive, texts.assertive);
  };
  show();
  parent.append(polite, assertive);
  const stop = live.subscribe(show);
  return {
    polite,
    assertive,
    destroy: () => {
      stop();
      polite.remove();
      assertive.remove();
    },
  };
}
