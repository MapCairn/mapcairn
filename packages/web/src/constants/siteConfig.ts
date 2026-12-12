// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
/**
 * Canonical production origin, with no trailing slash.
 * @remarks Single source of truth for `workers/app.ts`'s old-hostname
 *   redirect target and for every absolute URL emitted by the generated
 *   `robots.txt`/`sitemap.xml`/`llms.txt` routes, so the production domain
 *   can't drift out of sync between them.
 */
export const SITE_URL = "https://mapcairn.org";

/**
 * What the site is, in a sentence or two, for search results and link
 * previews: the product page's description, and the site's own for a page
 * with none (an error page). Kept here, away from the product page's content,
 * so every page can use it without loading that content.
 */
export const PRODUCT_DESCRIPTION =
  "An open-source SDK for accessible, privacy-respecting map applications on MapLibre GL JS: a complete map interface as one standard custom element, open data layers as data, measuring and drawing tools, and a design system. Apache-2.0.";

/** The path of the product page, the site's front page. */
export const PRODUCT_PATH = "/";

/** The path of the playground: the reference site's map. */
export const PLAYGROUND_PATH = "/map";

/** The path of the privacy policy. */
export const PRIVACY_PATH = "/privacy";

/**
 * Where the documentation site is served, with a trailing slash. A second
 * Worker answers it (`sites/docs`) on its own hostname, so it is not a route
 * of this app.
 */
export const DOCS_URL = "https://docs.mapcairn.org/";

/** The documentation site's blog, with a trailing slash. */
export const BLOG_URL = `${DOCS_URL}blog/`;

/**
 * Where the Storybook workbench of the map element's interface is served, with
 * a trailing slash. A third Worker answers it (`sites/storybook`) on its own
 * hostname. The documentation site names the same address
 * (`sites/docs/src/siteConfig.ts`).
 */
export const STORYBOOK_URL = "https://storybook.mapcairn.org/";

/** The public repository that holds the site's source code, linked from Help. */
export const SOURCE_REPOSITORY_URL = "https://github.com/MapCairn/mapcairn";

/**
 * The hostnames that stay attached to the Worker only to redirect: the
 * previous domain (`mapcairn.com` and its `www` form), the retired
 * `mapcairn.timothybrits.co.za` and the `www` form of the current domain. A
 * page on any of them goes to {@link SITE_URL}, so an address that was shared
 * widely keeps working.
 */
export const REDIRECTED_HOSTNAMES: readonly string[] = [
  "www.mapcairn.org",
  "mapcairn.com",
  "www.mapcairn.com",
  "mapcairn.timothybrits.co.za",
];

/**
 * Every origin the Worker serves the site on. A client error report from any
 * of them is accepted, so a page still open on a redirected address can
 * report an error.
 */
export const SITE_ORIGINS: readonly string[] = [
  new URL(SITE_URL).origin,
  ...REDIRECTED_HOSTNAMES.map((hostname) => `https://${hostname}`),
];

/** Pixel width of `public/og-image.png`, the Open Graph/Twitter card preview image (`scripts/generateOgImage.ts`), matching its `og:image:width`/`twitter:image` meta tags. */
export const OG_IMAGE_WIDTH = 1200;

/** Pixel height of `public/og-image.png`, matching its `og:image:height` meta tag. */
export const OG_IMAGE_HEIGHT = 630;
