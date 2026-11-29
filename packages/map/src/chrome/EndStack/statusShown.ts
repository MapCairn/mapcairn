// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { createContext } from "react";

/**
 * Whether a status message (a banner of the bottom-centre slot) is showing.
 * The element's interface provides it; without a provider it is false. It is
 * internal to `@mapcairn/map`: the end stack reads it, and no entry point
 * exports it.
 */
export const StatusShownContext = createContext(false);
