// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { SYMBOL_PAGE_ROBOTS } from "../src/robots";
import { htmlFiles } from "./builtSite";
import { API_FILE } from "./machineData";
import { pagePathToUrl } from "./searchRecords";
import { MARKDOWN_COPY_HEADER_RULE } from "./securityHeaders";

/** The site's origin and base path, which the sitemap's addresses carry. */
export interface SiteAddress {
  readonly origin: string;
  readonly baseUrl: string;
}

/** The robots meta tag of a page: its `content`, or null when the page has none. */
export function robotsContent(html: string): string | null {
  for (const [tag] of html.matchAll(/<meta\b[^>]*>/gi)) {
    if (/\sname="robots"/i.test(tag)) {
      return /\scontent="([^"]*)"/i.exec(tag)?.[1] ?? "";
    }
  }
  return null;
}

function asksNotToIndex(html: string): boolean {
  return /noindex/i.test(robotsContent(html) ?? "");
}

/**
 * Whether a built page asks to be left out of the site's own search: it asks
 * not to be indexed, and is not a single-symbol page, whose tag
 * ({@link SYMBOL_PAGE_ROBOTS}) keeps it from search engines only. An unlisted
 * post is the case this answers yes for.
 * @param html - One built page.
 */
export function hidesFromSiteSearch(html: string): boolean {
  return asksNotToIndex(html) && robotsContent(html) !== SYMBOL_PAGE_ROBOTS;
}

/** The addresses `sitemap.xml` lists, or null when the file is missing. */
function sitemapAddresses(build: string): Set<string> | null {
  const file = join(build, "sitemap.xml");
  if (!existsSync(file)) {
    return null;
  }
  const xml = readFileSync(file, "utf8");
  return new Set(
    [...xml.matchAll(/<loc>([^<]*)<\/loc>/g)].map((match) => match[1] ?? ""),
  );
}

/** The addresses of the single-symbol pages `api.json` lists. */
function symbolAddresses(build: string): Set<string> {
  try {
    const data = JSON.parse(readFileSync(join(build, API_FILE), "utf8")) as {
      entries?: { pageUrl?: string }[];
    };
    return new Set(
      (data.entries ?? []).flatMap((entry) =>
        entry.pageUrl ? [entry.pageUrl] : [],
      ),
    );
  } catch {
    return new Set();
  }
}

/** What is wrong with one page: how it is marked, against what the sitemap says. */
function pageFindings(
  file: string,
  html: string,
  symbol: boolean,
  inApiReference: boolean,
  listed: boolean,
): string[] {
  const findings: string[] = [];
  const marked = asksNotToIndex(html);
  if (symbol && robotsContent(html) !== SYMBOL_PAGE_ROBOTS) {
    findings.push(`${file} is a symbol page and is not marked noindex.`);
  }
  if (!symbol && inApiReference && marked) {
    findings.push(`${file} is not a symbol page and is marked noindex.`);
  }
  if (marked && listed) {
    findings.push(`The sitemap lists the noindex page ${file}.`);
  }
  if (!marked && !listed) {
    findings.push(`The sitemap does not list ${file}.`);
  }
  return findings;
}

/**
 * What is wrong with how a build keeps pages from search engines. The Markdown
 * copies need `_headers` to send `X-Robots-Tag: noindex` for them. A
 * single-symbol API page (the pages `api.json` lists) must carry the robots
 * tag; every other page under the API reference must not. And the sitemap must
 * list exactly the pages that are not marked: a marked page in it, or an
 * unmarked one missing from it, is a finding. The not-found page, which is no
 * address anyone links to, is left out.
 * @param build - The build folder.
 * @param address - The site's origin and base path.
 */
export function indexingFindings(
  build: string,
  address: SiteAddress,
): string[] {
  const findings: string[] = [];
  const headers = readFileSync(join(build, "_headers"), "utf8");
  if (!headers.includes(`\n${MARKDOWN_COPY_HEADER_RULE}\n`)) {
    findings.push(
      "_headers does not send X-Robots-Tag: noindex for the Markdown copies.",
    );
  }
  const listed = sitemapAddresses(build);
  if (listed === null) {
    return [...findings, "sitemap.xml is missing."];
  }
  const symbols = symbolAddresses(build);
  const apiPrefix = `${address.baseUrl}api/`;
  for (const file of htmlFiles(build).filter((name) =>
    name.endsWith("index.html"),
  )) {
    const path = pagePathToUrl(file, address.baseUrl);
    const url = `${address.origin}${path}`;
    findings.push(
      ...pageFindings(
        file,
        readFileSync(join(build, file), "utf8"),
        symbols.has(url),
        path.startsWith(apiPrefix),
        listed.has(url),
      ),
    );
  }
  return findings;
}
