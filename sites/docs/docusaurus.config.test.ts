// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { describe, expect, it } from "vitest";
import config from "./docusaurus.config";
import { docsMissingFromSidebar, sidebarDocIds } from "./scripts/docChecks";
import { SDK_VERSION } from "./scripts/sdkVersion";
import { sidebar } from "./sidebars";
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

  it("has no blog, and serves the docs from the site's root", () => {
    const [, options] = (config.presets ?? [])[0] as [
      string,
      Record<string, unknown>,
    ];
    expect(options.blog).toBe(false);
    expect(options.pages).toBe(false);
    expect((options.docs as { routeBasePath: string }).routeBasePath).toBe("/");
  });

  it("says in the footer, on every page, which version of the SDK the pages are checked against", () => {
    const footer = config.themeConfig?.footer as { copyright: string };
    expect(footer.copyright).toContain(
      `checked against <code>@mapcairn/sdk</code> ${SDK_VERSION}`,
    );
    expect(footer.copyright).not.toContain("%sdkVersion%");
  });

  it("links the Storybook workbench from the footer", () => {
    const footer = config.themeConfig?.footer as {
      links: { items: { label?: string; href?: string }[] }[];
    };
    const items = footer.links.flatMap((group) => group.items);
    expect(items).toContainEqual({ label: "Storybook", href: STORYBOOK_URL });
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
    expect(config.plugins).toHaveLength(3);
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
