// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import {
  MCP_INDEX_FILE,
  type McpIndex,
  type McpIndexPage,
  type McpIndexSection,
} from "../scripts/mcpIndex";
import { PART_CEILING } from "../scripts/repositoryDocParts";
import {
  excerptSegments,
  HEADING_BOOST,
  PAGE_BOOST,
  tokenize,
} from "../src/search/searchEngine";
import { SITE_ORIGIN } from "../src/siteConfig";

/** The part of the Worker's static assets binding the index uses. */
export interface AssetsFetcher {
  fetch(request: Request): Promise<Response>;
}

/**
 * The most characters of a page `read` returns: the size the generator cuts
 * the long repository documents to, so every part of them is read whole. A
 * longer page is cut at the end of a line and marked as cut, with the address
 * of its whole Markdown copy.
 */
export const MAX_PAGE_CHARACTERS = PART_CEILING;

/**
 * The most distinct words of a query a search looks for; later ones are left
 * out. Every section is checked for every word, so the cap bounds the work one
 * search can ask for, whatever the query's length.
 */
export const MAX_QUERY_TERMS = 16;

/** A page, as `list_pages` gives it. */
export interface PageSummary {
  readonly title: string;
  /** The page's address on the site, such as `/guides/theming/`. */
  readonly path: string;
  readonly description: string;
}

/** A section a search found. */
export interface SearchHit {
  /** The title of the page the section is on. */
  readonly title: string;
  /** The section's heading, empty for a page's introduction. */
  readonly heading: string;
  /** The page's address on the site. */
  readonly path: string;
  /** The heading's anchor, without `#`, empty for a page's introduction. */
  readonly anchor: string;
  /** A short excerpt of the section around the first match. */
  readonly snippet: string;
}

/** A page's Markdown copy, as `read_page` gives it. */
export interface PageText {
  readonly title: string;
  readonly path: string;
  /** The address of the whole Markdown copy. */
  readonly markdownUrl: string;
  readonly text: string;
  /** Whether `text` was cut at the limit. */
  readonly truncated: boolean;
}

/** The documentation, read from the build's own files. */
export interface DocsIndex {
  /** The pages `llms.txt` lists, in the order of the sidebar. */
  pages(): readonly PageSummary[];
  /**
   * The sections of every page that best match a query, at most `limit`.
   * @param query - The words to look for.
   * @param limit - The most results to return.
   */
  search(query: string, limit: number): SearchHit[];
  /**
   * A page's Markdown copy, or undefined when `path` is not the path of a
   * page in the index. Nothing is fetched for a path that is not.
   * @param path - The page's path, as `pages()` or `search()` give it.
   * @param maxCharacters - Where to cut a long page.
   */
  read(path: string, maxCharacters?: number): Promise<PageText | undefined>;
}

const UNAVAILABLE = "The documentation index is not available.";

async function readAsset(
  assets: AssetsFetcher,
  url: URL,
  failure: string,
): Promise<string> {
  const response = await assets.fetch(new Request(url));
  if (!response.ok) {
    throw new Error(failure);
  }
  return response.text();
}

/** The page's path with its closing slash, the form the index uses. */
function withClosingSlash(path: string): string {
  return path.endsWith("/") ? path : `${path}/`;
}

/** A section with its page and the lower-case text a search compares. */
interface Searchable {
  readonly section: McpIndexSection;
  readonly page: McpIndexPage;
  readonly heading: string;
  readonly title: string;
  readonly text: string;
  /** What names the section: its heading, or the page title for an introduction. */
  readonly label: string;
}

interface Scored {
  readonly found: Searchable;
  readonly score: number;
  readonly every: boolean;
  readonly exact: boolean;
}

function searchableOf(index: McpIndex): Searchable[] {
  return index.sections.flatMap((section) => {
    const page = index.pages[section.page];
    if (page === undefined) {
      return [];
    }
    const heading = section.heading.toLowerCase();
    const title = page.title.toLowerCase();
    return [
      {
        section,
        page,
        heading,
        title,
        text: section.text.toLowerCase(),
        label: heading === "" ? title : heading,
      },
    ];
  });
}

/**
 * How well a section matches the terms: a term in the heading counts
 * {@link HEADING_BOOST}, in the page title {@link PAGE_BOOST} and in the
 * text 1, as in the site's search box.
 */
function scoreOf(
  found: Searchable,
  terms: readonly string[],
  wanted: string,
): Scored {
  let score = 0;
  let every = true;
  for (const term of terms) {
    const weight =
      (found.heading.includes(term) ? HEADING_BOOST : 0) +
      (found.title.includes(term) ? PAGE_BOOST : 0) +
      (found.text.includes(term) ? 1 : 0);
    every &&= weight > 0;
    score += weight;
  }
  return { found, score, every, exact: found.label === wanted };
}

/** Exact names first, then sections with every term, then by score. */
function byRank(a: Scored, b: Scored): number {
  return (
    Number(b.exact) - Number(a.exact) ||
    Number(b.every) - Number(a.every) ||
    b.score - a.score
  );
}

function hitOf({ found }: Scored, terms: readonly string[]): SearchHit {
  return {
    title: found.page.title,
    heading: found.section.heading,
    path: found.page.path,
    anchor: found.section.anchor,
    snippet: excerptSegments(found.section.text, terms)
      .map((segment) => segment.text)
      .join(""),
  };
}

/**
 * A search over every section, read in one pass. It needs no index built in
 * memory, which would cost more than the searches a Worker instance serves.
 */
function searchSections(
  sections: readonly Searchable[],
  query: string,
  limit: number,
): SearchHit[] {
  const terms = [...new Set(tokenize(query))].slice(0, MAX_QUERY_TERMS);
  if (terms.length === 0) {
    return [];
  }
  const wanted = query.trim().toLowerCase();
  const matches = sections
    .map((found) => scoreOf(found, terms, wanted))
    .filter((scored) => scored.score > 0);
  const complete = matches.filter((scored) => scored.every || scored.exact);
  return (complete.length > 0 ? complete : matches)
    .sort(byRank)
    .slice(0, limit)
    .map((scored) => hitOf(scored, terms));
}

/** Code units 0xD800 to 0xDBFF start a character written as two units. */
function endsInsideCharacter(text: string): boolean {
  const last = text.charCodeAt(text.length - 1);
  return last >= 0xd800 && last <= 0xdbff;
}

/** A page's text cut to at most `max` characters, at the end of a line where one fits. */
function cut(text: string, max: number): { text: string; truncated: boolean } {
  if (text.length <= max) {
    return { text, truncated: false };
  }
  const head = text.slice(0, max);
  const lineEnd = head.lastIndexOf("\n");
  if (lineEnd > 0) {
    return { text: head.slice(0, lineEnd + 1), truncated: true };
  }
  return {
    text: endsInsideCharacter(head) ? head.slice(0, -1) : head,
    truncated: true,
  };
}

/**
 * Reads the build's MCP index (`mcp-index.json`, written by
 * `plugins/mcpIndexPlugin.ts`) through the assets binding.
 * @param assets - The Worker's static assets.
 * @param origin - The origin to ask the binding on: the request's own, since
 *   a local dev server refuses another host. The live binding ignores it.
 */
export async function loadDocsIndex(
  assets: AssetsFetcher,
  origin: string = SITE_ORIGIN,
): Promise<DocsIndex> {
  const index = JSON.parse(
    await readAsset(assets, new URL(`/${MCP_INDEX_FILE}`, origin), UNAVAILABLE),
  ) as McpIndex;
  const sections = searchableOf(index);
  const byPath = new Map(index.pages.map((page) => [page.path, page]));
  const listed = index.pages
    .filter((page) => page.listed)
    .map(({ title, path, description }) => ({ title, path, description }));
  return {
    pages: () => listed,
    search: (query, limit) => searchSections(sections, query, limit),
    async read(path, maxCharacters = MAX_PAGE_CHARACTERS) {
      const page = byPath.get(withClosingSlash(path));
      if (page === undefined) {
        return undefined;
      }
      const copy = await readAsset(
        assets,
        new URL(page.copy, origin),
        "The page's Markdown copy is not available.",
      );
      return {
        title: page.title,
        path: page.path,
        markdownUrl: `${SITE_ORIGIN}${page.copy}`,
        ...cut(copy, maxCharacters),
      };
    },
  };
}

/** The index of each assets binding, loaded once while the Worker lives. */
const loaded = new WeakMap<AssetsFetcher, Promise<DocsIndex>>();

/**
 * The index for an assets binding, loaded on first use and kept for the life
 * of the Worker instance: the file is part of the deployed build, so it does
 * not change under it. A failed load is not kept, so the next request tries
 * again.
 * @param assets - The Worker's static assets.
 * @param origin - The origin of the request, as `loadDocsIndex` takes it.
 */
export function docsIndexFor(
  assets: AssetsFetcher,
  origin: string = SITE_ORIGIN,
): Promise<DocsIndex> {
  const known = loaded.get(assets);
  if (known !== undefined) {
    return known;
  }
  const loading = loadDocsIndex(assets, origin);
  loaded.set(assets, loading);
  loading.catch(() => loaded.delete(assets));
  return loading;
}
