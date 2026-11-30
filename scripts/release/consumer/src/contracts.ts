// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import * as contracts from "@mapcairn/core/contracts";
import { defineMapCairnElement } from "@mapcairn/map";

// Only a type check reads this file: it proves the second entry point of
// `core` and the map element's definition resolve and have declarations that
// compile.
export const ENTRY_POINTS = { contracts, defineMapCairnElement };
