// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { AFRIKAANS } from "@mapcairn/core/languages/af";
import { AF_HOST_MESSAGES } from "./afHost";

/** Every Afrikaans message the host shows: the SDK's pack and the host's own text, for `MessageKey`. */
export const AF_CATALOGUE = { ...AFRIKAANS.messages, ...AF_HOST_MESSAGES };
