// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import type { MessageCatalogue } from "@mapcairn/core";
import { useEffect, useRef } from "react";
import { useMatches } from "react-router";
import { composeTitle, pageTitleHandle } from "../i18n/pageTitle";

/** Props for {@link DocumentTitle}. */
export interface DocumentTitleProps {
  /** The catalogue the page speaks, whichever store the caller reads it from. */
  readonly messages: MessageCatalogue;
}

/**
 * Keeps the browser tab's title in the language the interface speaks. The
 * server renders the English title from each route's `meta`; once the app
 * runs, this sets `document.title` from the catalogue text of the page name
 * the route's `handle` gives (`PageTitleHandle`). A page whose route has no
 * such handle gets back the title the document had when this first mounted,
 * which is the server's English one, so it never keeps the previous page's
 * title. It renders nothing.
 */
export function DocumentTitle({ messages }: DocumentTitleProps) {
  const handle = pageTitleHandle(useMatches());
  const key = handle?.titleKey;
  const brand = handle?.brand;
  const initialTitle = useRef<string | undefined>(undefined);
  useEffect(() => {
    initialTitle.current ??= document.title;
    if (key === undefined || brand === undefined) {
      document.title = initialTitle.current;
      return;
    }
    document.title = composeTitle(messages.t(key, {}), brand);
  }, [messages, key, brand]);
  return null;
}
