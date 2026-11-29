// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { useSyncExternalStore } from "react";

/** The reading direction the page has, as `<html dir>` says it. */
type Direction = "ltr" | "rtl";

function subscribe(onChange: () => void): () => void {
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ["dir"],
  });
  return () => observer.disconnect();
}

function current(): Direction {
  return document.documentElement.dir === "rtl" ? "rtl" : "ltr";
}

/**
 * The page's reading direction, kept as `<html dir>` changes (the host's
 * `HostDocument` writes it from the language in use, and a page may be given
 * another). Render it only in the browser, where there is a document.
 */
export function useDocumentDirection(): Direction {
  return useSyncExternalStore(subscribe, current, current);
}
