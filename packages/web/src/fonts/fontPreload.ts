// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import latinFontUrl from "@fontsource-variable/ibm-plex-sans/files/ibm-plex-sans-latin-wght-normal.woff2?url";

/**
 * Link descriptors that preload the Latin face of IBM Plex Sans, for a route's
 * `links` export. Only this face is preloaded: it covers the interface copy,
 * while Latin Extended loads on demand through its `unicode-range`.
 * @remarks The href is Vite's `?url` import of the Fontsource file, and
 *   `@mapcairn/theme/fonts.css` names a byte-identical copy (`fontFiles.test.ts`
 *   checks it), so Vite's content hash gives both the same build URL and the
 *   request the stylesheet makes matches the preload.
 *   Without `crossOrigin: "anonymous"` the browser would fetch the font twice,
 *   because font requests are always CORS-enabled.
 */
export const fontPreloadLinks = [
  {
    rel: "preload",
    href: latinFontUrl,
    as: "font",
    type: "font/woff2",
    crossOrigin: "anonymous",
  },
] as const;
