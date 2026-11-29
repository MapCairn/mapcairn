// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import type { Services } from "@mapcairn/core";
import { createContext } from "react";

/** The services of the tree, or null outside a provider. Not exported from the package. */
export const ServicesContext = createContext<Services | null>(null);
