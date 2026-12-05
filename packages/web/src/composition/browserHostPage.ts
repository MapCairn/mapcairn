// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { reloadPage } from "../adapters/page/reloadPage";
import type { HostPageDependencies } from "../host/startHostPage";
import { installErrorReporting } from "./errorReporting";
import { resolveDeviceLanguage } from "./storedLanguage";

/** What `startHostPage` reads and does in a browser: this document, the host's error reporting, language and reload. */
export function browserHostPage(): HostPageDependencies {
  return {
    document,
    installErrorReporting,
    resolveLanguage: resolveDeviceLanguage,
    reload: reloadPage,
  };
}
