// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
/**
 * What a scenario's steps use to find and press things: a control by its test
 * id, or by the message key its name comes from, so the step works in both
 * languages and never copies a word of the interface.
 */
import { EN_GB_CATALOGUE, type SdkMessageKey } from "@mapcairn/core";
import { AFRIKAANS } from "@mapcairn/core/languages/af";
import { userEvent, waitFor, within } from "storybook/test";

/**
 * How long a step waits for the interface to draw, in milliseconds. The map
 * loads its tools and panels lazily, so the first draw of a story takes longer
 * than the testing library's own second.
 */
export const DRAW_WAIT_MS = 15_000;

/** The wait every query here uses. */
const WAIT = { timeout: DRAW_WAIT_MS };

/** Escapes text for a regular expression. */
function escaped(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * The accessible name a message key gives in English or in Afrikaans, as a
 * pattern. Use it for a key whose text has no placeholder.
 */
export function named(key: SdkMessageKey): RegExp {
  const english = EN_GB_CATALOGUE[key];
  const afrikaans = AFRIKAANS.messages[key] ?? english;
  return new RegExp(`^(${escaped(english)}|${escaped(afrikaans)})$`, "i");
}

/** Finds the element with this test id, waiting for it to be drawn. */
export function byTestId(root: HTMLElement, id: string): Promise<HTMLElement> {
  return within(root).findByTestId(id, {}, WAIT);
}

/** Finds a button by the message key its name comes from, waiting for it to be drawn. */
export function buttonNamed(
  root: HTMLElement,
  key: SdkMessageKey,
): Promise<HTMLElement> {
  return within(root).findByRole("button", { name: named(key) }, WAIT);
}

/** Presses the element with this test id. */
export async function pressTestId(
  root: HTMLElement,
  id: string,
): Promise<void> {
  await userEvent.click(await byTestId(root, id));
}

/** Presses a button by the message key its name comes from. */
export async function pressButton(
  root: HTMLElement,
  key: SdkMessageKey,
): Promise<void> {
  await userEvent.click(await buttonNamed(root, key));
}

/** Types text into the input with this test id. */
export async function typeInto(
  root: HTMLElement,
  id: string,
  text: string,
): Promise<void> {
  await userEvent.type(await byTestId(root, id), text);
}

/** Waits until a test id is out of the map. */
export async function untilGone(root: HTMLElement, id: string): Promise<void> {
  await waitFor(() => {
    if (root.querySelector(`[data-testid="${id}"]`) !== null) {
      throw new Error(`${id} is still shown.`);
    }
  }, WAIT);
}

/** Waits until a test id is in the map. */
export async function untilShown(root: HTMLElement, id: string): Promise<void> {
  await waitFor(() => {
    if (root.querySelector(`[data-testid="${id}"]`) === null) {
      throw new Error(`${id} is not shown yet.`);
    }
  }, WAIT);
}
