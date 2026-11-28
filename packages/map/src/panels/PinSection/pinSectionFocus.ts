// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { createContext } from "react";

/**
 * Moves focus to the Pin section's heading, which `PinSection` offers to what
 * it draws. Outside a Pin section it does nothing. It is not exported from the
 * package.
 */
export const PinSectionFocus = createContext<() => void>(() => {});
