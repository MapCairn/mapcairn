// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import type { MapCairnMapElement } from "./types";

declare global {
  interface HTMLElementTagNameMap {
    /** The map element: see {@link MapCairnMapElement}. */
    "mapcairn-map": MapCairnMapElement;
  }
}
