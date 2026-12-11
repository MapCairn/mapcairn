// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors

/**
 * The documentation site's canonical origin, with no trailing slash. The
 * Worker's Custom Domain (`cloudflare.config.ts`) and Docusaurus's `url` both
 * come from here, so a change of hostname is one edit.
 */
export const SITE_ORIGIN = "https://docs.mapcairn.org";

/**
 * The reference site's origin, with no trailing slash. The documentation
 * links to its pages by full address, because they are on another origin;
 * `siteConfig.test.ts` keeps it equal to the reference site's own constant.
 */
export const HOST_ORIGIN = "https://mapcairn.org";

/**
 * Where the reference site serves the product page's link preview image. The
 * documentation uses that one file rather than a copy, so the card is drawn
 * and changed in one place; `siteConfig.test.ts` keeps the path, size and alt
 * text equal to the reference site's own.
 */
export const SHARE_IMAGE_PATH = "/og-sdk.png";

/** The link preview image's absolute address, which a crawler fetches from the reference site. */
export const SHARE_IMAGE_URL = `${HOST_ORIGIN}${SHARE_IMAGE_PATH}`;

/** The link preview image's width in pixels. */
export const SHARE_IMAGE_WIDTH = 1200;

/** The link preview image's height in pixels. */
export const SHARE_IMAGE_HEIGHT = 630;

/** What the link preview image shows, for a person who cannot see it. */
export const SHARE_IMAGE_ALT =
  "MapCairn: an accessible map element for MapLibre. Search, measuring, drawing and layers built in, in any framework or none, beside a survey sheet of contour lines with a pin, a measured line and a cairn.";

/**
 * Where the Storybook workbench is served, with a trailing slash;
 * `siteConfig.test.ts` keeps it equal to the reference site's own constant.
 */
export const STORYBOOK_URL = "https://storybook.mapcairn.org/";

/** Where the site is served on its origin, with both slashes. */
export const BASE_URL = "/";

/** The project's public repository. */
export const REPOSITORY_URL = "https://github.com/MapCairn/mapcairn";
