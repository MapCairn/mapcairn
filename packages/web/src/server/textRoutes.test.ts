// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { existsSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { DOCS_URL, SITE_URL } from "../constants/siteConfig";
import {
  DISCUSSIONS_LINK,
  EMBED_EXCERPT,
  EXAMPLE_APP_LINK,
  HEADLINE,
  INSTALL_OPTIONS,
  lineToText,
  NPM_ACTION,
  PUBLIC_SERVICES_NOTE,
  RELEASE_NOTES_LINK,
  SECTIONS,
  SPONSOR_LINK,
  STATUS_LINE,
  STORYBOOK_LINK,
} from "../product/productContent";
import { productMarkdown } from "../product/productMarkdown";
import { servedPaths } from "./servedPaths";
import { TEXT_ROUTES, type TextRoute, textResponse } from "./textRoutes";

/** The text file served at `path`. */
function routeAt(file: string): TextRoute {
  const found = TEXT_ROUTES.find((route) => route.path === file);
  expect(found, file).toBeDefined();
  return found as TextRoute;
}

describe("textResponse", () => {
  it("gives the body with its type and an hour's public caching", async () => {
    const response = textResponse({
      path: "/x",
      contentType: "text/plain; charset=utf-8",
      body: "hello",
    });
    expect(await response.text()).toBe("hello");
    expect(response.headers.get("Content-Type")).toBe(
      "text/plain; charset=utf-8",
    );
    expect(response.headers.get("Cache-Control")).toBe("public, max-age=3600");
  });
});

describe("the text routes", () => {
  it("are the five files, each served once", () => {
    expect(TEXT_ROUTES.map((route) => route.path)).toEqual([
      "/robots.txt",
      "/sitemap.xml",
      "/llms.txt",
      "/llms-full.txt",
      "/index.md",
    ]);
  });

  it("carry the types the files have always had", () => {
    expect(
      Object.fromEntries(
        TEXT_ROUTES.map((route) => [route.path, route.contentType]),
      ),
    ).toEqual({
      "/robots.txt": "text/plain; charset=utf-8",
      "/sitemap.xml": "application/xml; charset=utf-8",
      "/llms.txt": "text/plain; charset=utf-8",
      "/llms-full.txt": "text/plain; charset=utf-8",
      "/index.md": "text/markdown; charset=utf-8",
    });
  });
});

describe("/robots.txt", () => {
  const body = routeAt("/robots.txt").body;

  it("allows all crawlers and points at the generated sitemap", () => {
    expect(body).toContain("User-agent: *");
    expect(body).toContain("Allow: /");
    expect(body).toContain(`Sitemap: ${SITE_URL}/sitemap.xml`);
  });

  it("also names the documentation site's sitemap, because a crawler reads only this file", () => {
    expect(body).toContain(`Sitemap: ${DOCS_URL}sitemap.xml`);
  });

  it("welcomes search and AI crawlers in a comment and blocks nothing", () => {
    expect(body).toMatch(/^# .*open source/m);
    expect(body).toMatch(/^# .*AI crawlers are welcome/m);
    expect(body).not.toMatch(/^Disallow:/m);
  });
});

describe("/sitemap.xml", () => {
  const body = routeAt("/sitemap.xml").body;

  it("lists the product page, the playground and the privacy policy as absolute URLs", () => {
    const locations = [...body.matchAll(/<loc>([^<]+)<\/loc>/g)].map(
      (match) => match[1],
    );
    expect(locations).toEqual([
      `${SITE_URL}/`,
      `${SITE_URL}/map`,
      `${SITE_URL}/privacy`,
    ]);
  });

  it("lists only pages the Worker serves, and no date it cannot know", () => {
    const paths = new Set(servedPaths());
    for (const [, page] of body.matchAll(/<loc>[^<]+?\/([^/<]*)<\/loc>/g)) {
      expect(paths.has(page ?? "")).toBe(true);
    }
    expect(body).not.toContain("<lastmod>");
  });
});

const REPO_ROOT = path.resolve(__dirname, "../../../..");
const RAW_PREFIX = "https://raw.githubusercontent.com/MapCairn/mapcairn/main/";
const BLOB_PREFIX = "https://github.com/MapCairn/mapcairn/blob/main/";

/** Every Markdown link target in a text. */
function linkTargets(text: string): string[] {
  return [...text.matchAll(/\]\(([^)\s]+)\)/g)].map((match) => match[1] ?? "");
}

/** The paths the Worker serves, `""` for the index. */
const SERVED = new Set(servedPaths());

/** Checks a link points at a page the site serves or a file the repository has. */
function expectResolves(target: string): void {
  if (target.startsWith(`${DOCS_URL}`)) {
    // The documentation site is a second Worker, built by `sites/docs`.
    const guide = target.match(/\/guides\/([\w-]+)(?:\.md|\/)$/)?.[1];
    if (guide !== undefined) {
      expect(
        existsSync(path.join(REPO_ROOT, `sites/docs/docs/guides/${guide}.md`)),
        target,
      ).toBe(true);
      return;
    }
    expect([
      `${DOCS_URL}llms.txt`,
      `${DOCS_URL}pages.json`,
      `${DOCS_URL}api.json`,
      `${DOCS_URL}`,
    ]).toContain(target);
    return;
  }
  if (target.startsWith(`${SITE_URL}/`)) {
    const page = target.slice(SITE_URL.length + 1).split("#")[0] ?? "";
    expect(SERVED.has(page), target).toBe(true);
    return;
  }
  for (const prefix of [RAW_PREFIX, BLOB_PREFIX]) {
    if (target.startsWith(prefix)) {
      const file = target.slice(prefix.length).split("#")[0] ?? "";
      expect(existsSync(path.join(REPO_ROOT, file)), target).toBe(true);
      return;
    }
  }
  if (target === EXAMPLE_APP_LINK.href) {
    expect(existsSync(path.join(REPO_ROOT, "examples/embed")), target).toBe(
      true,
    );
    return;
  }
  // Pages that are not files: the repository's own release and discussion pages, its sponsors page and the Storybook workbench.
  if (
    [
      NPM_ACTION.href,
      RELEASE_NOTES_LINK.href,
      DISCUSSIONS_LINK.href,
      SPONSOR_LINK.href,
      STORYBOOK_LINK.href,
    ].includes(target)
  ) {
    return;
  }
  expect(target, "a link outside the site and the repository").toMatch(
    /^https:\/\/github\.com\/MapCairn\/mapcairn$/,
  );
}

/** A text with the install commands and the link to the npm package taken out. */
function withoutNpmLink(text: string): string {
  return INSTALL_OPTIONS.reduce(
    (rest, { command }) => rest.replaceAll(command, ""),
    text,
  )
    .replaceAll(NPM_ACTION.href, "")
    .replaceAll(NPM_ACTION.text, "");
}

describe("/llms.txt", () => {
  const text = routeAt("/llms.txt").body;
  const full = routeAt("/llms-full.txt").body;

  it("is plain text in the llmstxt.org layout: an h1, a one-sentence summary, then sections of links", () => {
    const lines = text.split("\n");
    expect(lines[0]).toBe("# MapCairn");
    expect(lines[2]).toMatch(/^> MapCairn is an open-source SDK.*\.$/);
    // One sentence: no full stop inside it is followed by a space.
    expect(lines[2]).not.toMatch(/\. /);
    expect([...text.matchAll(/^## (.+)$/gm)].map((match) => match[1])).toEqual([
      "Product",
      "Playground",
      "Docs",
      "Policies and source",
      "Optional",
    ]);
  });

  it("says the playground's public search and routing services are not for other sites' production traffic", () => {
    expect(text).toContain(PUBLIC_SERVICES_NOTE);
    expect(full).toContain(PUBLIC_SERVICES_NOTE);
  });

  it("puts the product first and the playground second", () => {
    expect(text.indexOf(`(${SITE_URL}/)`)).toBeLessThan(
      text.indexOf(`(${SITE_URL}/map)`),
    );
  });

  it("says what MapCairn is not and how to use it today, and leads with the install commands and says nothing else about npm but the link to the package", () => {
    expect(text).toContain(
      "It is not a hosted service, a dataset or a GIS analysis engine",
    );
    for (const { command } of INSTALL_OPTIONS) {
      expect(text).toContain(command);
    }
    expect(text).toContain("advanced option");
    expect(text).toContain(`[${NPM_ACTION.text}](${NPM_ACTION.href})`);
    expect(withoutNpmLink(text)).not.toMatch(/npm/i);
    expect(withoutNpmLink(full)).not.toMatch(/npm/i);
  });

  it("links only to pages the site serves and files the repository has", () => {
    const targets = linkTargets(text);
    expect(targets.length).toBeGreaterThan(10);
    for (const target of targets) {
      expectResolves(target);
    }
  });

  it("links the documentation site, its llms.txt and its full text", () => {
    expect(linkTargets(text)).toEqual(
      expect.arrayContaining([
        `${DOCS_URL}`,
        `${DOCS_URL}llms.txt`,
        `${DOCS_URL}pages.json`,
        `${DOCS_URL}api.json`,
      ]),
    );
  });

  it("lists the licence guide, the public API guide and the changelog among the documents", () => {
    for (const guide of ["licence", "public-api"]) {
      expect(text).toContain(`(${DOCS_URL}guides/${guide}.md)`);
    }
    expect(text).toContain(`(${RAW_PREFIX}CHANGELOG.md)`);
  });

  it("links the release notes, the security policy and Discussions, and says the licence allows commercial use and the SDK is before 1.0", () => {
    expect(linkTargets(text)).toEqual(
      expect.arrayContaining([
        RELEASE_NOTES_LINK.href,
        DISCUSSIONS_LINK.href,
        `${BLOB_PREFIX}.github/SECURITY.md`,
      ]),
    );
    expect(text).toContain("The licence allows commercial use");
    expect(text).toContain(STATUS_LINE);
    expect(text).toContain(EXAMPLE_APP_LINK.href);
  });

  it("links to each target once", () => {
    const targets = linkTargets(text);
    expect(new Set(targets).size).toBe(targets.length);
  });
});

describe("/llms-full.txt", () => {
  const text = routeAt("/llms-full.txt").body;

  it("is /llms.txt followed by the product page's whole text", () => {
    expect(text.startsWith(routeAt("/llms.txt").body)).toBe(true);
    expect(text.endsWith(productMarkdown())).toBe(true);
  });

  it("links only to pages the site serves and files the repository has", () => {
    for (const target of linkTargets(text)) {
      expectResolves(target);
    }
  });
});

describe("/index.md, the product page as Markdown", () => {
  const text = routeAt("/index.md").body;

  it("is Markdown, with the page's h1 first", () => {
    expect(text.startsWith(`# ${HEADLINE}\n`)).toBe(true);
  });

  it("has every section the page has, in the same order, with its text", () => {
    const headings = [...text.matchAll(/^## (.+)$/gm)].map((match) => match[1]);
    expect(headings).toEqual(SECTIONS.map((section) => section.heading));
    for (const section of SECTIONS) {
      for (const block of section.blocks) {
        if (block.kind === "paragraph") {
          for (const run of block.text) {
            expect(text).toContain(lineToText([run]));
          }
        }
      }
    }
  });

  it("carries the page's excerpt of the embedding example as a code block under its name, and not the whole app", () => {
    expect(text).toContain(
      `\`src/main.ts, an excerpt\`:\n\n\`\`\`ts\n${EMBED_EXCERPT}\n\`\`\``,
    );
    expect(text).not.toContain("createRoot(root)");
  });

  it("makes every link on the site absolute", () => {
    expect(text).not.toMatch(/\]\(\//);
    expect(text).toContain(`](${SITE_URL}/map)`);
    expect(text).toContain(`](${SITE_URL}/privacy)`);
  });
});
