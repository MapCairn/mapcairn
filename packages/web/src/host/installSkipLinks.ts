// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { SKIP_LINK_ATTRIBUTE } from "./pageMarkup";

/**
 * The skip link a click landed on, or null. One listener on the document
 * serves every skip link of the page.
 */
function skipLinkOf(event: Event): HTMLAnchorElement | null {
  if (!(event.target instanceof Element)) {
    return null;
  }
  return event.target.closest<HTMLAnchorElement>(`a[${SKIP_LINK_ATTRIBUTE}]`);
}

/**
 * Makes a skip link move focus to its target. The link is an ordinary anchor
 * to the target's id, which the browser follows without a script; the script
 * adds focus on the target, which a native hash jump does not always give. The
 * hash jump is prevented only when the target exists, so a link whose target is
 * missing still works as an anchor.
 * @returns The function that removes the listener.
 */
export function installSkipLinks(doc: Document): () => void {
  const onClick = (event: Event): void => {
    const link = skipLinkOf(event);
    if (link === null || event.defaultPrevented) {
      return;
    }
    const target = doc.getElementById(link.hash.slice(1));
    if (target === null) {
      return;
    }
    event.preventDefault();
    target.focus();
  };
  doc.addEventListener("click", onClick);
  return () => doc.removeEventListener("click", onClick);
}
