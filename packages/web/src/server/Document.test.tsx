/** @jsxImportSource hono/jsx */
// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { THEME_COLOR_META } from "@mapcairn/core";
import { describe, expect, it } from "vitest";
import { THEME_BOOTSTRAP_SCRIPT } from "../app/themeBootstrap";
import { buildPageMeta } from "../buildPageMeta";
import { SITE_LINKS } from "../headLinks";
import { jsonLdGraph, websiteNode } from "../structuredData";
import { Document, type DocumentProps } from "./Document";
import type { PageAssets } from "./pageAssets";
import { renderDocument } from "./render";

const ASSETS: PageAssets = {
  script: "/assets/js/page-privacy-a.js",
  preload: ["/assets/js/shared-b.js"],
  css: ["/assets/css/fonts-c.css", "/assets/css/page-privacy-a.css"],
  dev: false,
};

const TAGS = buildPageMeta({
  title: "Page <one> | MapCairn",
  description: 'A "quoted" description & more',
  url: "https://mapcairn.com/page",
  image: "map",
  structuredData: jsonLdGraph([websiteNode()]),
});

/** Renders a document with defaults a test overrides. */
async function render(overrides: Partial<DocumentProps> = {}) {
  return renderDocument(
    <Document nonce="n0nce" tags={TAGS} assets={ASSETS} {...overrides}>
      <main>body</main>
    </Document>,
  );
}

/**
 * The document's markup as inert elements: the `<html>` element becomes a
 * `<div>` with its attributes, and `<head>` and `<body>` are dropped by the
 * parser with their children kept in order. A template loads no stylesheet and
 * runs no script.
 */
function parse(html: string): HTMLElement {
  const template = document.createElement("template");
  template.innerHTML = html
    .replace(/^<!DOCTYPE html><html/, "<div")
    .replace(/<\/html>$/, "</div>");
  return template.content.firstElementChild as HTMLElement;
}

/** Every element of the document that matches `selector`. */
function elements(html: string, selector: string): Element[] {
  return [...parse(html).querySelectorAll(selector)];
}

describe("Document", () => {
  it("starts with the doctype and writes the default language and direction", async () => {
    const html = await render();
    expect(html.startsWith("<!DOCTYPE html><html")).toBe(true);
    const root = parse(html);
    expect(root.getAttribute("lang")).toBe("en-GB");
    expect(root.getAttribute("dir")).toBe("ltr");
    expect(root.hasAttribute("data-fixed-language")).toBe(false);
  });

  it("marks a page with a fixed language, which the theme script then leaves alone", async () => {
    const root = parse(await render({ fixedLanguage: "ar" }));
    expect(root.getAttribute("lang")).toBe("ar");
    expect(root.getAttribute("dir")).toBe("rtl");
    expect(root.getAttribute("data-fixed-language")).toBe("true");
  });

  it("has the charset first, then both theme-colour tags and the Windows tile tags", async () => {
    const html = await render();
    expect(parse(html).firstElementChild?.outerHTML).toMatch(
      /^<meta charset="utf-8"/i,
    );
    const colours = elements(html, 'meta[name="theme-color"]');
    expect(colours.map((tag) => tag.getAttribute("content"))).toEqual([
      THEME_COLOR_META.light,
      THEME_COLOR_META.dark,
    ]);
    expect(colours.map((tag) => tag.getAttribute("media"))).toEqual([
      "(prefers-color-scheme: light)",
      "(prefers-color-scheme: dark)",
    ]);
    expect(elements(html, 'meta[name^="msapplication-"]')).toHaveLength(2);
  });

  it("carries the pre-paint theme script byte for byte, with no attribute, so its hash allows it", async () => {
    const html = await render();
    expect(html).toContain(`<script>${THEME_BOOTSTRAP_SCRIPT}</script>`);
  });

  it("renders the title and the tags buildPageMeta made, escaped", async () => {
    const html = await render();
    expect(elements(html, "title")[0]?.textContent).toBe(
      "Page <one> | MapCairn",
    );
    expect(
      elements(html, 'meta[name="description"]')[0]?.getAttribute("content"),
    ).toBe('A "quoted" description & more');
    expect(
      elements(html, 'meta[property="og:url"]')[0]?.getAttribute("content"),
    ).toBe("https://mapcairn.com/page");
    expect(html).not.toContain("<one>");
  });

  it("writes the structured data as JSON a crawler reads, which no string in it can close", async () => {
    const tags = buildPageMeta({
      title: "t",
      description: "d",
      url: "https://mapcairn.com/x",
      image: "map",
      structuredData: { name: "</script><script>alert(1)</script>" },
    });
    const html = await render({ tags });
    const [data] = elements(html, 'script[type="application/ld+json"]');
    expect(JSON.parse(data?.textContent ?? "")).toEqual({
      name: "</script><script>alert(1)</script>",
    });
    expect(elements(html, "script")).toHaveLength(3);
  });

  it("links the site's icons, manifest and font preload, and the page's own links", async () => {
    const html = await render({
      links: [{ rel: "canonical", href: "https://mapcairn.com/page" }],
    });
    for (const link of SITE_LINKS) {
      expect(
        elements(html, `link[rel="${link.rel}"][href="${link.href}"]`),
        link.href,
      ).toHaveLength(1);
    }
    const [font] = elements(html, 'link[rel="preload"][as="font"]');
    expect(font?.getAttribute("crossorigin")).toBe("anonymous");
    expect(
      elements(html, 'link[rel="canonical"]')[0]?.getAttribute("href"),
    ).toBe("https://mapcairn.com/page");
  });

  it("links the page's stylesheets, preloads its chunks and loads its entry as a module with the nonce", async () => {
    const html = await render();
    expect(
      elements(html, 'link[rel="stylesheet"]').map((tag) =>
        tag.getAttribute("href"),
      ),
    ).toEqual(ASSETS.css);
    expect(
      elements(html, 'link[rel="modulepreload"]').map((tag) =>
        tag.getAttribute("href"),
      ),
    ).toEqual(ASSETS.preload);
    const [entry] = elements(html, `script[src="${ASSETS.script}"]`);
    expect(entry?.getAttribute("type")).toBe("module");
    expect(entry?.getAttribute("nonce")).toBe("n0nce");
    expect(html.indexOf(ASSETS.script)).toBeGreaterThan(html.indexOf("<body"));
  });

  it("puts a nonce on every script that has a source, and none on the theme script", async () => {
    const html = await render({ assets: { ...ASSETS, dev: true } });
    const withSource = elements(html, "script[src]");
    expect(withSource).toHaveLength(2);
    for (const script of withSource) {
      expect(script.getAttribute("nonce")).toBe("n0nce");
    }
    const inline = elements(html, "script:not([src]):not([type])");
    expect(inline).toHaveLength(1);
    expect(inline[0]?.hasAttribute("nonce")).toBe(false);
  });

  it("loads Vite's client before the entry in dev only", async () => {
    expect(await render()).not.toContain("/@vite/client");
    const dev = await render({ assets: { ...ASSETS, dev: true } });
    expect(dev.indexOf("/@vite/client")).toBeGreaterThan(-1);
    expect(dev.indexOf("/@vite/client")).toBeLessThan(
      dev.indexOf(ASSETS.script),
    );
  });

  it("loads no script file when a page has no entry", async () => {
    const html = await render({ assets: undefined });
    expect(elements(html, "script[src]")).toHaveLength(0);
    expect(elements(html, 'link[rel="modulepreload"]')).toHaveLength(0);
  });

  it("links a styles-only page's stylesheets and loads no script file and no chunk", async () => {
    const html = await render({ stylesOnly: true });
    expect(
      elements(html, 'link[rel="stylesheet"]').map((tag) =>
        tag.getAttribute("href"),
      ),
    ).toEqual(ASSETS.css);
    expect(elements(html, "script[src]")).toHaveLength(0);
    expect(elements(html, 'link[rel="modulepreload"]')).toHaveLength(0);
  });

  it("still loads a styles-only page's entry in dev, where the styles come through it", async () => {
    const html = await render({
      stylesOnly: true,
      assets: { ...ASSETS, css: [], dev: true },
    });
    expect(
      elements(html, "script[src]").map((tag) => tag.getAttribute("src")),
    ).toEqual(["/@vite/client", ASSETS.script]);
  });

  it("writes the page's content in the body", async () => {
    expect(elements(await render(), "main")[0]?.textContent).toBe("body");
  });

  it("quotes and escapes an address that holds markup", async () => {
    const html = await render({
      links: [{ rel: "canonical", href: '/x" onload="alert(1)' }],
    });
    expect(
      elements(html, 'link[rel="canonical"]')[0]?.getAttribute("href"),
    ).toBe('/x" onload="alert(1)');
    expect(elements(html, "[onload]")).toHaveLength(0);
  });
});
