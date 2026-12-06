// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { defineMapCairnElement } from "@mapcairn/map";
import { goToPage, openPageInNewTab } from "../adapters/page/pageLinks";
import { reloadPage } from "../adapters/page/reloadPage";
import type { MapPageDependencies } from "../host/startMapPage";
import { createServices } from "./createServices";
import { installErrorReporting } from "./errorReporting";

/**
 * What `startMapPage` reads and does in a browser: this document, how to build the
 * services the composition root makes, the map element's definition, the host's error
 * reporting, reload and links.
 */
export function browserMapPage(): MapPageDependencies {
  return {
    document,
    createServices,
    defineElement: () => {
      defineMapCairnElement();
    },
    installErrorReporting,
    reload: reloadPage,
    links: { goTo: goToPage, openTab: openPageInNewTab },
  };
}
