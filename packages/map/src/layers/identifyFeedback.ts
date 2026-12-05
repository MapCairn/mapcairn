// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { createWaitFeedback, type WaitFeedback } from "../session/waitFeedback";

/**
 * How long a lookup may run before the interface says it is waiting. An
 * answer that comes sooner shows nothing, so a quick tap does not flash a
 * line.
 */
export const IDENTIFY_FEEDBACK_MS = 400;

/** The "Looking up what is here" line's timing, with no framework. */
export type IdentifyFeedback = WaitFeedback;

/**
 * Whether to show the "Looking up what is here" line: told whether a lookup is
 * running (see `DataLayers.identifying`), true once it has run for
 * {@link IDENTIFY_FEEDBACK_MS}, and false again the moment it ends.
 */
export function createIdentifyFeedback(): IdentifyFeedback {
  return createWaitFeedback(IDENTIFY_FEEDBACK_MS);
}
