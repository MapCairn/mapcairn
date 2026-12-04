/** @jsxImportSource hono/jsx */
// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { languageDirection, THEME_COLOR_META } from "@mapcairn/core";
import type { Child } from "hono/jsx";
import { THEME_BOOTSTRAP_SCRIPT } from "../app/themeBootstrap";
import type { PageTag } from "../buildPageMeta";
import { BRAND_COLOUR } from "../constants/brandColour";
import { type HeadLink, SITE_LINKS } from "../headLinks";
import { DEFAULT_LANGUAGE, OFFERED_LANGUAGES } from "../i18n/hostLanguages";
import { jsonLdText } from "./jsonLd";
import type { PageAssets } from "./pageAssets";

/** Vite's own client, which a page in dev loads before its entry. */
const VITE_CLIENT = "/@vite/client";

/** Props for {@link Document}. */
export interface DocumentProps {
  /** The request's Content-Security-Policy nonce, written on every script with a source. */
  readonly nonce: string;
  /**
   * The language of a page that is in one language whatever the visitor chose,
   * such as the product page. The pre-paint theme script then leaves `lang`
   * and `dir` alone (`data-fixed-language`). A page that follows the visitor's
   * language leaves it out and starts in the default one.
   */
  readonly fixedLanguage?: string;
  /** The page's `<title>`, `<meta>` and JSON-LD tags, as `buildPageMeta` makes them. */
  readonly tags: readonly PageTag[];
  /** The page's own links, after the site's (the canonical address, an alternate). */
  readonly links?: readonly HeadLink[];
  /** The page's client entry, or nothing for a page that runs no script file. */
  readonly assets?: PageAssets;
  /**
   * Links the page's stylesheets and loads no script and no chunk, for a page
   * that runs no script file but has styles to link (the product page). The
   * dev server serves styles through the entry, so there it is still loaded.
   */
  readonly stylesOnly?: boolean;
  readonly children?: Child;
}

/** The direction the document starts in: the fixed language's, else the default's. */
function startingDirection(fixedLanguage: string | undefined): "ltr" | "rtl" {
  if (fixedLanguage !== undefined) {
    return languageDirection(fixedLanguage);
  }
  return languageDirection(DEFAULT_LANGUAGE, OFFERED_LANGUAGES);
}

/** One tag of the page's head. */
function HeadTag({ tag }: { readonly tag: PageTag }) {
  if ("title" in tag) {
    return <title>{tag.title}</title>;
  }
  if ("script:ld+json" in tag) {
    return (
      <script
        type="application/ld+json"
        // biome-ignore lint/security/noDangerouslySetInnerHtml: JSON-LD, written by jsonLdText so no string in it can close the element.
        dangerouslySetInnerHTML={{ __html: jsonLdText(tag["script:ld+json"]) }}
      />
    );
  }
  if ("name" in tag) {
    return <meta name={tag.name} content={tag.content} />;
  }
  return <meta property={tag.property} content={tag.content} />;
}

/** One of the site's or the page's own `<link>` tags. */
function HeadLinkTag({ link }: { readonly link: HeadLink }) {
  return (
    <link
      rel={link.rel}
      href={link.href}
      type={link.type}
      sizes={link.sizes}
      color={link.color}
      as={link.as}
      title={link.title}
      crossOrigin={link.crossOrigin}
    />
  );
}

/**
 * The whole document of a page the Worker renders: the head every page has
 * (charset, the two `theme-color` tags, the pinned pre-paint theme script, the
 * page's tags, the site's links, then the page's stylesheets, preloads and
 * entry) around the page's content.
 *
 * @remarks The theme script is inline and hashed in the Content-Security-Policy,
 *   so it carries no attribute and is written byte for byte; the page's entry
 *   is a module script with the request's nonce. `/` loads no script file, so
 *   `assets` is optional. Everything but the theme script goes through the
 *   renderer's escaping.
 */
export function Document({
  nonce,
  fixedLanguage,
  tags,
  links = [],
  assets,
  stylesOnly = false,
  children,
}: DocumentProps) {
  const scripted = assets !== undefined && (!stylesOnly || assets.dev);
  return (
    <html
      lang={fixedLanguage ?? DEFAULT_LANGUAGE}
      dir={startingDirection(fixedLanguage)}
      data-fixed-language={fixedLanguage === undefined ? undefined : "true"}
    >
      <head>
        <meta charset="utf-8" />
        <meta
          name="theme-color"
          content={THEME_COLOR_META.light}
          media="(prefers-color-scheme: light)"
        />
        <meta
          name="theme-color"
          content={THEME_COLOR_META.dark}
          media="(prefers-color-scheme: dark)"
        />
        <meta name="msapplication-TileColor" content={BRAND_COLOUR} />
        <meta name="msapplication-config" content="/browserconfig.xml" />
        <script
          // biome-ignore lint/security/noDangerouslySetInnerHtml: a fixed string built by core and allowed by its CSP hash; see THEME_BOOTSTRAP_SCRIPT.
          dangerouslySetInnerHTML={{ __html: THEME_BOOTSTRAP_SCRIPT }}
        />
        {tags.map((tag) => (
          <HeadTag key={JSON.stringify(tag)} tag={tag} />
        ))}
        {[...SITE_LINKS, ...links].map((link) => (
          <HeadLinkTag key={`${link.rel} ${link.href}`} link={link} />
        ))}
        {assets?.css.map((href) => (
          <link key={href} rel="stylesheet" href={href} />
        ))}
        {scripted
          ? assets.preload.map((href) => (
              <link key={href} rel="modulepreload" href={href} />
            ))
          : null}
      </head>
      <body>
        {children}
        {scripted && assets.dev ? (
          <script type="module" nonce={nonce} src={VITE_CLIENT} />
        ) : null}
        {scripted ? (
          <script type="module" nonce={nonce} src={assets.script} />
        ) : null}
      </body>
    </html>
  );
}
