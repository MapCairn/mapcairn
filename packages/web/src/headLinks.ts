// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { BRAND_COLOUR } from "./constants/brandColour";
import { fontPreloadLinks } from "./fonts/fontPreload";

/** One `<link>` in a page's head. */
export interface HeadLink {
  readonly rel: string;
  readonly href: string;
  readonly type?: string;
  readonly sizes?: string;
  readonly color?: string;
  readonly as?: string;
  readonly title?: string;
  readonly crossOrigin?: "anonymous";
}

/**
 * The links every page needs: the font preload, the icons and the manifest. A
 * page that needs more (the canonical address, the map's tile host) adds its
 * own.
 */
export const SITE_LINKS: readonly HeadLink[] = [
  ...fontPreloadLinks,
  {
    rel: "icon",
    href: "/favicon.svg",
    type: "image/svg+xml",
    sizes: "any",
  },
  { rel: "icon", href: "/favicon.ico", sizes: "48x48" },
  {
    rel: "icon",
    type: "image/png",
    sizes: "32x32",
    href: "/favicon-32x32.png",
  },
  {
    rel: "icon",
    type: "image/png",
    sizes: "16x16",
    href: "/favicon-16x16.png",
  },
  { rel: "apple-touch-icon", sizes: "180x180", href: "/apple-touch-icon.png" },
  { rel: "mask-icon", href: "/safari-pinned-tab.svg", color: BRAND_COLOUR },
  { rel: "manifest", href: "/site.webmanifest" },
];
