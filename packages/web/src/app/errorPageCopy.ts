// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import type { MessageKey } from "@mapcairn/core";

/** What went wrong, in the words the page shows. */
export type ErrorPageKind = "not-found" | "unexpected";

/** The catalogue keys of each kind's title and message. */
export const ERROR_PAGE_COPY: Readonly<
  Record<
    ErrorPageKind,
    { readonly title: MessageKey; readonly message: MessageKey }
  >
> = {
  "not-found": {
    title: "app.error.notFound.title",
    message: "app.error.notFound.message",
  },
  unexpected: {
    title: "app.error.unexpected.title",
    message: "app.error.unexpected.message",
  },
};
