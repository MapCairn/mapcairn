// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { useState } from "react";
import { useLatestRef } from "../hooks/useLatestRef";
import { createFocusTargets, type FocusTargets } from "./focusTargets";

/**
 * Makes the chrome's one set of focus targets (`createFocusTargets`), which
 * remembers the controls that open surfaces so closing a surface can put
 * focus back on the one that opened it. The set is made once and handed to
 * the parts as a property; `focusMap` may change, and the latest is used.
 *
 * @param focusMap Focuses the map region, for when the control that opened a
 *   surface no longer exists.
 */
export function useFocusTargets(focusMap: () => void): FocusTargets {
  const focusMapRef = useLatestRef(focusMap);
  const [targets] = useState(() =>
    createFocusTargets(() => {
      focusMapRef.current();
    }),
  );
  return targets;
}
