// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { AFRIKAANS } from "@mapcairn/core/languages/af";
import { AF_HOST_MESSAGES } from "../i18n/afHost";

/** Every Afrikaans message the host shows, as a test reads it: the SDK's pack and the host's own text, for `MessageKey`. The host builds the same merge in `hostLanguages.ts` when the language loads. */
export const AF_CATALOGUE = { ...AFRIKAANS.messages, ...AF_HOST_MESSAGES };
