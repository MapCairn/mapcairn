// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { SYMBOL_PAGE_ROBOTS } from "../src/robots";
import { BASE_URL } from "../src/siteConfig";
import {
  hidesFromSiteSearch,
  indexingFindings,
  robotsContent,
} from "./indexingChecks";
import { buildHeadersFile } from "./securityHeaders";

const CONTEXT = { origin: "https://x.test", baseUrl: BASE_URL };
const roots: string[] = [];

const robots = (content: string): string =>
  `<html><head><meta name="robots" content="${content}"></head><body></body></html>`;
const PLAIN = "<html><head></head><body></body></html>";

interface Site {
  /** Pages by folder, such as `api/core/add`, with their HTML. */
  pages: Record<string, string>;
  /** Addresses in the sitemap, as paths under the base path. */
  sitemap: string[];
  /** The symbol pages `api.json` lists. */
  symbols: string[];
  headers?: string;
}

/** The parts of a small built site that passes every check. */
const PASSING: Site = {
  pages: {
    "": PLAIN,
    "guides/theming": PLAIN,
    api: PLAIN,
    "api/core": PLAIN,
    "api/core/contracts": PLAIN,
    "api/core/add": robots(SYMBOL_PAGE_ROBOTS),
  },
  sitemap: ["", "guides/theming/", "api/", "api/core/", "api/core/contracts/"],
  symbols: ["api/core/add"],
};

/** A built site that passes every check, with the given parts replaced. */
function site(overrides: Partial<Site> = {}): string {
  const parts: Site = { ...PASSING, ...overrides };
  const root = mkdtempSync(join(tmpdir(), "docs-indexing-"));
  roots.push(root);
  const write = (name: string, text: string): void => {
    mkdirSync(dirname(join(root, name)), { recursive: true });
    writeFileSync(join(root, name), text);
  };
  for (const [folder, html] of Object.entries(parts.pages)) {
    write(join(folder, "index.html"), html);
  }
  write("404.html", robots("noindex"));
  write(
    "sitemap.xml",
    `<urlset>${parts.sitemap.map((path) => `<url><loc>${CONTEXT.origin}${CONTEXT.baseUrl}${path}</loc></url>`).join("")}</urlset>`,
  );
  write(
    "api.json",
    JSON.stringify({
      entries: parts.symbols.map((page) => ({
        pageUrl: `${CONTEXT.origin}${CONTEXT.baseUrl}${page}/`,
      })),
    }),
  );
  write("_headers", parts.headers ?? buildHeadersFile([]));
  return root;
}

afterEach(() => {
  for (const root of roots.splice(0)) {
    rmSync(root, { recursive: true, force: true });
  }
});

describe("robotsContent", () => {
  it("reads the robots meta tag of a page, or null", () => {
    expect(robotsContent(robots("noindex, follow"))).toBe("noindex, follow");
    expect(robotsContent(PLAIN)).toBeNull();
  });

  it("reads the tag the framework writes, with its own attribute before the name", () => {
    expect(
      robotsContent(
        '<head><meta data-rh="true" name="robots" content="noindex, follow"></head>',
      ),
    ).toBe("noindex, follow");
    expect(
      robotsContent('<meta data-rh="true" content="x" name="robots">'),
    ).toBe("x");
  });
});

describe("hidesFromSiteSearch", () => {
  it("hides a page that asks to be left out entirely, as an unlisted post does", () => {
    expect(hidesFromSiteSearch(robots("noindex, nofollow"))).toBe(true);
    expect(hidesFromSiteSearch(robots("noindex"))).toBe(true);
  });

  it("keeps a page that only asks search engines not to index it, as a symbol page does", () => {
    expect(hidesFromSiteSearch(robots(SYMBOL_PAGE_ROBOTS))).toBe(false);
    expect(hidesFromSiteSearch(PLAIN)).toBe(false);
  });
});

describe("indexingFindings", () => {
  it("passes when symbol pages are marked and unlisted, and every other page is listed", () => {
    expect(indexingFindings(site(), CONTEXT)).toEqual([]);
  });

  it("fails when _headers has no noindex rule for the Markdown copies", () => {
    const findings = indexingFindings(
      site({ headers: "/*\n  X-Frame-Options: DENY\n" }),
      CONTEXT,
    );
    expect(findings).toEqual([
      "_headers does not send X-Robots-Tag: noindex for the Markdown copies.",
    ]);
  });

  it("fails when a symbol page is not marked", () => {
    const findings = indexingFindings(
      site({ pages: { ...PASSING.pages, "api/core/add": PLAIN } }),
      CONTEXT,
    );
    expect(findings).toContain(
      "api/core/add/index.html is a symbol page and is not marked noindex.",
    );
  });

  it("fails when a symbol page is in the sitemap", () => {
    const findings = indexingFindings(
      site({ sitemap: [...PASSING.sitemap, "api/core/add/"] }),
      CONTEXT,
    );
    expect(findings).toContain(
      "The sitemap lists the noindex page api/core/add/index.html.",
    );
  });

  it("fails when a package or entry point page is marked noindex", () => {
    const findings = indexingFindings(
      site({
        pages: { ...PASSING.pages, "api/core/contracts": robots("noindex") },
      }),
      CONTEXT,
    );
    expect(findings).toContain(
      "api/core/contracts/index.html is not a symbol page and is marked noindex.",
    );
  });

  it("fails when an indexable page is missing from the sitemap", () => {
    const findings = indexingFindings(
      site({ sitemap: ["", "api/", "api/core/", "api/core/contracts/"] }),
      CONTEXT,
    );
    expect(findings).toContain(
      "The sitemap does not list guides/theming/index.html.",
    );
  });

  it("fails when the sitemap is missing", () => {
    const root = site();
    rmSync(join(root, "sitemap.xml"));
    expect(indexingFindings(root, CONTEXT)).toContain(
      "sitemap.xml is missing.",
    );
  });

  it("leaves the not-found page alone, which is neither listed nor an indexable page", () => {
    expect(indexingFindings(site(), CONTEXT)).not.toContain(
      "The sitemap does not list 404.html.",
    );
  });
});
