// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
/**
 * English-only text the interface may write inline. Every entry names a file,
 * says why the text is not looked up through the message catalogue, and may
 * name one exact text; an entry without `text` covers the whole file. A stale
 * entry (one that matches nothing) fails the test, so the list cannot outlive
 * the text it excuses.
 *
 * Everything a visitor can see in the host app is in the catalogue, the
 * privacy page included, except the product page at `/`, which is English
 * only by decision. The design guide entries stay: that guide and its test page are built
 * only in development and test builds, so no visitor sees it. The other
 * entries are the product page's two files and the product name in the map
 * page's hidden heading.
 *
 * @type {ReadonlyArray<{ file: string, text?: string, reason: string }>}
 */
export const COPY_ALLOWLIST = [
  {
    file: "packages/web/src/designGuide/HostThemeSection.tsx",
    reason:
      "The developer design guide exists only in development and test builds and is not shown to visitors; see #271.",
  },
  {
    file: "packages/web/src/designGuide/MapSection.tsx",
    reason:
      "The developer design guide exists only in development and test builds and is not shown to visitors; see #271.",
  },
  {
    file: "packages/web/src/designGuide/DesignGuide.tsx",
    reason:
      "The developer design guide exists only in development and test builds and is not shown to visitors; see #271.",
  },
  {
    file: "packages/web/src/designGuide/FontSection.tsx",
    reason:
      "The developer design guide exists only in development and test builds and is not shown to visitors; see #271.",
  },
  {
    file: "packages/web/src/designGuide/FoundationSections.tsx",
    reason:
      "The developer design guide exists only in development and test builds and is not shown to visitors; see #271.",
  },
  {
    file: "packages/web/src/designGuide/TwoMaps.tsx",
    text: "Two maps",
    reason:
      "The heading of the two-maps test page, which exists only in development and test builds and is not shown to visitors.",
  },
  {
    file: "packages/web/src/server/pages/MapDocument.tsx",
    text: "MapCairn",
    reason:
      "The product name in the visually hidden page heading, spelt the same in every language.",
  },
  {
    file: "packages/web/src/product/ProductPage.tsx",
    reason:
      "Developer-facing product page, English only; Afrikaans later is one small pull request.",
  },
];
