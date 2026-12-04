// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { useEffect, useState, useSyncExternalStore } from "react";
import { createIdentifyFeedback } from "./identifyFeedback";

/**
 * Whether to show the "Looking up what is here" line, read from
 * {@link createIdentifyFeedback} for a React reader. Deletable once its
 * callers are not React.
 */
export function useIdentifyFeedback(identifying: boolean): boolean {
  const [feedback] = useState(createIdentifyFeedback);
  const late = useSyncExternalStore(
    feedback.subscribe,
    feedback.getSnapshot,
    () => false,
  );
  useEffect(() => feedback.set(identifying), [feedback, identifying]);
  useEffect(() => feedback.dispose, [feedback]);
  return identifying && late;
}
