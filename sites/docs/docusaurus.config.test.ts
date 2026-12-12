// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { describe, expect, it } from "vitest";
import config from "./docusaurus.config";
import { docsMissingFromSidebar, sidebarDocIds } from "./scripts/docChecks";
import { SDK_VERSION } from "./scripts/sdkVersion";
import { sidebar } from "./sidebars";
import { FOOTER_LINKS } from "./src/footerLinks";
import { LLMS_FILE, LLMS_LABEL } from "./src/markdownLinks";
import {
  BASE_URL,
  SHARE_IMAGE_ALT,
  SHARE_IMAGE_HEIGHT,
  SHARE_IMAGE_URL,
  SHARE_IMAGE_WIDTH,
  SITE_ORIGIN,
  STORYBOOK_URL,
} from "./src/siteConfig";

describe("docusaurus.config", () => {
  it("fails the build on a broken link, anchor or Markdown link, and on a duplicate route", () => {
    expect(config.onBrokenLinks).toBe("throw");
    expect(config.onBrokenAnchors).toBe("throw");
    expect(config.onDuplicateRoutes).toBe("throw");
    expect(config.markdown?.hooks?.onBrokenMarkdownLinks).toBe("throw");
  });

  it("is built for the base path on the reference site's origin", () => {
    expect(config.url).toBe(SITE_ORIGIN);
    expect(config.baseUrl).toBe(BASE_URL);
  });

  it("serves the docs from the site's root and the blog at /blog, with feeds, one shared author and no tag, archive or comment pages of its own", () => {
    const [, options] = (config.presets ?? [])[0] as [
      string,
      Record<string, unknown>,
    ];
    expect(options.pages).toBe(false);
    expect((options.docs as { routeBasePath: string }).routeBasePath).toBe("/");
    const blog = options.blog as Record<string, unknown>;
    expect(blog.routeBasePath).toBe("blog");
    expect(blog.authorsMapPath).toBe("authors.yml");
    expect(blog.feedOptions).toEqual({ type: ["rss", "atom"] });
    expect(blog.archiveBasePath).toBeNull();
    expect(blog.showReadingTime).toBe(false);
    expect(blog.onInlineAuthors).toBe("throw");
  });

  it("says in the footer, on every page, which version of the SDK the pages are checked against", () => {
    const footer = config.themeConfig?.footer as { copyright: string };
    expect(footer.copyright).toContain(
      `checked against <code>@mapcairn/sdk</code> ${SDK_VERSION}`,
    );
    expect(footer.copyright).not.toContain("%sdkVersion%");
  });

  it("renders its footer from the shared list, one link for each entry, with the blog and Storybook among them", () => {
    const footer = config.themeConfig?.footer as {
      links: { items: { html?: string }[] }[];
    };
    const items = footer.links.flatMap((group) => group.items);
    expect(items).toEqual(
      FOOTER_LINKS.map(({ text, href }) => ({
        html: `<a class="footer__link-item" href="${href}">${text}</a>`,
      })),
    );
    expect(items).toContainEqual({
      html: `<a class="footer__link-item" href="${STORYBOOK_URL}">Storybook</a>`,
    });
    expect(items).toContainEqual({
      html: `<a class="footer__link-item" href="${BASE_URL}blog/">Blog</a>`,
    });
  });

  it("links the index of Markdown copies from the footer as a plain link to the file", () => {
    const footer = config.themeConfig?.footer as {
      links: { items: { label?: string; html?: string }[] }[];
    };
    const items = footer.links.flatMap((group) => group.items);
    expect(items).toContainEqual({
      html: `<a class="footer__link-item" href="${BASE_URL}${LLMS_FILE}">${LLMS_LABEL}</a>`,
    });
  });

  it("gives every page the reference site's share image, with its size and alt text", () => {
    const { image, metadata } = config.themeConfig as {
      image: string;
      metadata: Array<Record<string, string>>;
    };
    expect(image).toBe(SHARE_IMAGE_URL);
    expect(metadata).toEqual(
      expect.arrayContaining([
        { property: "og:image:width", content: String(SHARE_IMAGE_WIDTH) },
        { property: "og:image:height", content: String(SHARE_IMAGE_HEIGHT) },
        { property: "og:image:alt", content: SHARE_IMAGE_ALT },
        { name: "twitter:image:alt", content: SHARE_IMAGE_ALT },
      ]),
    );
  });

  it("holds no third-party plugin, theme, script or client module of its own", () => {
    expect(config.plugins).toHaveLength(5);
    expect(config.themes).toBeUndefined();
    expect(config.scripts).toBeUndefined();
    expect(config.clientModules).toBeUndefined();
    expect(config.stylesheets).toBeUndefined();
  });

  it("loads no analytics, search service or other third-party plugin", () => {
    const [, options] = (config.presets ?? [])[0] as [
      string,
      Record<string, unknown>,
    ];
    for (const key of ["gtag", "googleAnalytics", "googleTagManager"]) {
      expect(options[key]).toBeUndefined();
    }
    expect(
      (config.themeConfig as Record<string, unknown>).algolia,
    ).toBeUndefined();
  });
});

describe("the sidebar", () => {
  it("lists every page in docs/", () => {
    const docsDir = new URL("./docs", import.meta.url).pathname;
    expect(docsMissingFromSidebar(docsDir, sidebarDocIds(sidebar))).toEqual([]);
  });
});
