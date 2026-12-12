// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import type { HostMessageKey } from "../i18n/hostMessages";

/** What went wrong, in the words the page shows. */
export type ErrorPageKind = "not-found" | "unexpected";

/** The catalogue keys of each kind's title and message. */
export const ERROR_PAGE_COPY: Readonly<
  Record<
    ErrorPageKind,
    { readonly title: HostMessageKey; readonly message: HostMessageKey }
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
