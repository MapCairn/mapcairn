// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { useEffect, useState } from "react";
import { startWaitLimit } from "./waitLimit";

export { ELEMENTS_LOAD_TIMEOUT_MS } from "./waitLimit";

/**
 * Whether a wait has lasted `limitMs` ({@link startWaitLimit}). Once true it
 * stays true for the component, so what it has said about the wait stays true
 * if the thing waited for arrives later. Deletable once the owner of the wait
 * is not React.
 *
 * @param waiting Whether the wait is on. No time is counted while it is off.
 */
export function useWaitedTooLong(waiting: boolean, limitMs: number): boolean {
  const [tooLong, setTooLong] = useState(false);
  useEffect(() => {
    if (!waiting) {
      return;
    }
    return startWaitLimit(limitMs, () => setTooLong(true));
  }, [waiting, limitMs]);
  return tooLong;
}
