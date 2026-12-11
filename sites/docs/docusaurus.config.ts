// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import type { Config } from "@docusaurus/types";
import machineDataPlugin from "./plugins/machineDataPlugin";
import markdownCopiesPlugin from "./plugins/markdownCopiesPlugin";
import mcpIndexPlugin from "./plugins/mcpIndexPlugin";
import { remarkFlowchart } from "./plugins/remarkFlowchart";
import { remarkSdkVersion } from "./plugins/remarkSdkVersion";
import searchIndexPlugin from "./plugins/searchIndexPlugin";
import securityHeadersPlugin from "./plugins/securityHeadersPlugin";
import { SDK_VERSION as sdkVersion } from "./scripts/sdkVersion";
import { LLMS_FILE, LLMS_LABEL } from "./src/markdownLinks";
import {
  BASE_URL,
  HOST_ORIGIN,
  REPOSITORY_URL,
  SHARE_IMAGE_ALT,
  SHARE_IMAGE_HEIGHT,
  SHARE_IMAGE_URL,
  SHARE_IMAGE_WIDTH,
  SITE_ORIGIN,
  STORYBOOK_URL,
} from "./src/siteConfig";

/**
 * An empty Prism theme. Highlighting is done by stylesheet rules on the token
 * classes (`src/css/custom.css`), which read the project's tokens, because a
 * theme object makes the framework write colours as inline `style` attributes
 * and the Content-Security-Policy has no inline style.
 */
const classOnlyPrismTheme = { plain: {}, styles: [] };

/**
 * A link to a page of the reference site, which is on another origin and not
 * part of this site. The framework puts its base path in front of an `href`
 * in the footer, so these two are written as HTML, which it leaves as
 * written. The header's links are in `src/headerLinks.ts`.
 */
function hostLink(path: string, label: string, className: string): string {
  return `<a class="${className}" href="${HOST_ORIGIN}${path}">${label}</a>`;
}

/**
 * The footer's link to the index of Markdown copies. It is a plain link to a
 * file the build writes after the framework checks its links, so it is
 * written as HTML, which the framework leaves as written, and
 * `verifyBuild.ts` checks that every page carries it and that the file exists.
 */
const llmsLink = `<a class="footer__link-item" href="${BASE_URL}${LLMS_FILE}">${LLMS_LABEL}</a>`;

const config: Config = {
  title: "MapCairn documentation",
  tagline: "Mark the way. Documentation for the MapCairn SDK.",
  url: SITE_ORIGIN,
  baseUrl: BASE_URL,
  trailingSlash: true,
  baseUrlIssueBanner: false,
  future: {
    v4: { removeLegacyPostBuildHeadAttribute: true },
    // rspack builds the site faster than webpack with the same output, but
    // writes no `*.LICENSE.txt` files; `ATTRIBUTIONS.md` carries the notices.
    faster: {
      ssgWorkerThreads: true,
      rspackBundler: true,
      rspackPersistentCache: true,
    },
  },
  onBrokenLinks: "throw",
  onBrokenAnchors: "throw",
  onDuplicateRoutes: "throw",
  // `.md` files are CommonMark, so a guide may hold `{`, `<` and `>` in prose
  // as it does on GitHub; only `.mdx` files are MDX.
  markdown: {
    format: "detect",
    hooks: { onBrokenMarkdownLinks: "throw" },
  },
  i18n: {
    defaultLocale: "en",
    locales: ["en"],
    localeConfigs: { en: { htmlLang: "en-GB" } },
  },
  headTags: [
    {
      tagName: "link",
      attributes: { rel: "icon", href: "/favicon.svg", type: "image/svg+xml" },
    },
  ],
  plugins: [
    searchIndexPlugin,
    machineDataPlugin,
    mcpIndexPlugin,
    securityHeadersPlugin,
    markdownCopiesPlugin(sdkVersion),
  ],
  presets: [
    [
      "classic",
      {
        docs: {
          routeBasePath: "/",
          sidebarPath: "./sidebars.ts",
          editUrl: `${REPOSITORY_URL}/edit/main/sites/docs/`,
          remarkPlugins: [remarkSdkVersion(sdkVersion), remarkFlowchart()],
        },
        blog: {
          routeBasePath: "blog",
          path: "./blog",
          authorsMapPath: "authors.yml",
          onInlineAuthors: "throw",
          onUntruncatedBlogPosts: "throw",
          archiveBasePath: null,
          showReadingTime: false,
          feedOptions: { type: ["rss", "atom"] },
          editUrl: `${REPOSITORY_URL}/edit/main/sites/docs/`,
        },
        pages: false,
        theme: {
          customCss: [
            "./src/css/fonts.css",
            "./src/css/generated/infima.css",
            "./src/css/generated/syntax.css",
            "./src/css/custom.css",
            "./src/css/generated/design-tokens.css",
          ],
        },
        sitemap: { changefreq: null, priority: null },
      },
    ],
  ],
  themeConfig: {
    // `image` writes `og:image` and `twitter:image` on every page; the size and
    // alt text have no field of their own, so they are site metadata.
    image: SHARE_IMAGE_URL,
    metadata: [
      { property: "og:image:width", content: String(SHARE_IMAGE_WIDTH) },
      { property: "og:image:height", content: String(SHARE_IMAGE_HEIGHT) },
      { property: "og:image:alt", content: SHARE_IMAGE_ALT },
      { name: "twitter:image:alt", content: SHARE_IMAGE_ALT },
    ],
    colorMode: { defaultMode: "light", respectPrefersColorScheme: true },
    navbar: {
      items: [],
    },
    footer: {
      links: [
        {
          items: [
            { label: "Blog", to: "/blog/" },
            { label: "Source code", href: REPOSITORY_URL },
            { label: "Storybook", href: STORYBOOK_URL },
            {
              label: "Sponsor MapCairn",
              href: "https://github.com/sponsors/MapCairn",
            },
            {
              html: hostLink("/map", "Try the playground", "footer__link-item"),
            },
            {
              html: hostLink("/privacy", "Privacy policy", "footer__link-item"),
            },
            { html: llmsLink },
          ],
        },
      ],
      copyright: `Built with love in South Africa. MapCairn is open source under the Apache-2.0 licence. These pages are checked against <code>@mapcairn/sdk</code> ${sdkVersion}, the version in this repository.`,
    },
    prism: {
      theme: classOnlyPrismTheme,
      darkTheme: classOnlyPrismTheme,
      additionalLanguages: ["bash"],
    },
  },
};

export default config;
