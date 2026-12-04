// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { defineMapCairnElement } from "@mapcairn/map";
import { checkDocumentFont } from "../designGuide/documentFont";
import type { DesignPageDependencies } from "../designGuide/startDesignPage";
import { createServices } from "./createServices";
import { installErrorReporting } from "./errorReporting";

/**
 * What `startDesignPage` reads and does in a browser: this document, how to
 * build the services the composition root makes, the map element's definition, the
 * host's error reporting and the font gate against this document's fonts.
 */
export function browserDesignPage(): DesignPageDependencies {
  return {
    document,
    createServices,
    defineElement: () => {
      defineMapCairnElement();
    },
    installErrorReporting,
    checkFont: checkDocumentFont,
  };
}
