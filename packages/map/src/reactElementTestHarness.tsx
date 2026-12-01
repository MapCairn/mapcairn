// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { act, configure } from "@testing-library/react";
import { LitElement } from "lit";

/** How many rounds of draws {@link drawPendingElements} allows: an element draws the elements it composes. */
const MAX_ROUNDS = 5;

/** Whether a private element sits inside another: a control that an element composes. */
function isComposed(element: Element): boolean {
  for (
    let parent = element.parentElement;
    parent;
    parent = parent.parentElement
  ) {
    if (parent.localName.startsWith("mapcairn-")) {
      return true;
    }
  }
  return false;
}

/**
 * Draws, now, every private Lit element that another one composes and that
 * has a render waiting, in place of the microtask that would draw it. Test
 * support for a React test that renders a part whose private element composes
 * others (the layer item draws its switch and controls a microtask after its
 * own nodes) and queries at once. An element a React part draws is left to
 * its own flush, and the page never calls this: there the microtask runs
 * before anything a person can do.
 */
export function drawPendingElements(): void {
  for (let round = 0; round < MAX_ROUNDS; round += 1) {
    const waiting = [...document.querySelectorAll("*")].filter(
      (element): element is LitElement =>
        element instanceof LitElement &&
        element.isUpdatePending &&
        isComposed(element),
    );
    if (waiting.length === 0) {
      return;
    }
    // In `act`, because an element that reports as it draws (a turn-off row
    // that takes focus holds the Undo countdown) updates React's state, which
    // must be committed before the test goes on.
    act(() => {
      for (const element of waiting) {
        (element as unknown as { performUpdate(): void }).performUpdate();
      }
    });
  }
}

/**
 * Testing Library's `act`, then {@link drawPendingElements}, also after an
 * async callback has settled. A test file that needs the elements drawn at
 * once imports this in place of the library's.
 */
export function actAndDraw(callback: () => Promise<unknown>): Promise<void>;
export function actAndDraw(callback: () => unknown): void;
export function actAndDraw(callback: () => unknown): Promise<void> | undefined {
  const result = act(callback as () => Promise<unknown>) as unknown;
  drawPendingElements();
  if (
    typeof (result as PromiseLike<unknown> | undefined)?.then === "function"
  ) {
    return Promise.resolve(result).then(() => drawPendingElements());
  }
  return undefined;
}

/**
 * Makes every event a React test fires with Testing Library draw the
 * elements it brings in the same turn ({@link drawPendingElements}). Call it
 * once at the top of a test file that needs it; a render, a re-render and an
 * {@link actAndDraw} outside an event draw them themselves.
 */
export function drawElementsWithEvents(): void {
  configure({
    eventWrapper: (fire) => {
      let result: unknown;
      act(() => {
        result = fire();
      });
      drawPendingElements();
      return result;
    },
  });
}
