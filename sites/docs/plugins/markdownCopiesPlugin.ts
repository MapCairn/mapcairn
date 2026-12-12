// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import type { LoadContext, Plugin } from "@docusaurus/types";
import { sidebarDocIds } from "../scripts/docChecks";
import {
  type CopyContext,
  copyText,
  type DocPage,
  llmsFullFiles,
  llmsFullIndexTxt,
  llmsTxt,
  parseDocSource,
  robotsTxt,
} from "../scripts/markdownCopies";
import { sidebar } from "../sidebars";

/**
 * Reads the pages the sidebar lists, in its order.
 * @param docsDir - The folder the docs plugin reads.
 */
export function readDocPages(docsDir: string): DocPage[] {
  return sidebarDocIds(sidebar).map((id) =>
    parseDocSource(id, readFileSync(join(docsDir, `${id}.md`), "utf8")),
  );
}

/** The name of a blog post's file: its date, then its words, as `blog/` holds it. */
const POST_FILE = /^\d{4}-\d{2}-\d{2}-.+\.md$/;

/**
 * Reads the blog's posts, newest first. A post is a page like any other: it
 * has a Markdown copy, a place in the llms files and a record in the MCP
 * index. Its source has no heading of its own (the title is in the front
 * matter), so the copy starts with one.
 * @param blogDir - The folder the blog plugin reads.
 */
export function readBlogPages(blogDir: string): DocPage[] {
  return readdirSync(blogDir)
    .filter((file) => POST_FILE.test(file))
    .sort()
    .reverse()
    .map((file) => {
      const page = parseDocSource(
        `blog/${file.replace(/\.md$/, "")}`,
        readFileSync(join(blogDir, file), "utf8"),
      );
      return { ...page, body: `# ${page.title}\n\n${page.body}` };
    });
}

/**
 * Every page of the site that has a Markdown copy: the documentation in the
 * sidebar's order, then the blog's posts.
 * @param siteDir - The site's folder.
 */
export function readSitePages(siteDir: string): DocPage[] {
  return [
    ...readDocPages(join(siteDir, "docs")),
    ...readBlogPages(join(siteDir, "blog")),
  ];
}

/**
 * Writes the agent-facing files into a finished build: a Markdown copy of
 * every page, `llms.txt`, the `llms-full-<area>` files, an `llms-full.txt` that only points to them, and `robots.txt`, and, in each
 * page's head, a link to its copy. All static files: nothing negotiates on a
 * request header, so a page view never runs the Worker.
 * @param outDir - The build folder.
 * @param pages - Every page, in sidebar order.
 * @param context - The site's origin, base path, version and names.
 */
export function writeMarkdownFiles(
  outDir: string,
  pages: readonly DocPage[],
  context: CopyContext,
): void {
  for (const page of pages) {
    const target = join(outDir, page.copyPath);
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, copyText(page, pages, context));
    const html = join(outDir, page.permalink.slice(1), "index.html");
    writeFileSync(
      html,
      readFileSync(html, "utf8").replace(
        "</head>",
        `<link rel="alternate" type="text/markdown" href="${context.baseUrl}${page.copyPath}"></head>`,
      ),
    );
  }
  writeFileSync(join(outDir, "llms.txt"), llmsTxt(pages, context));
  writeFileSync(
    join(outDir, "llms-full.txt"),
    llmsFullIndexTxt(pages, context),
  );
  for (const file of llmsFullFiles(pages, context)) {
    writeFileSync(join(outDir, file.name), file.text);
  }
  writeFileSync(join(outDir, "robots.txt"), robotsTxt(context));
}

/**
 * The Docusaurus plugin that runs {@link writeMarkdownFiles} after the build.
 * @param siteVersion - The SDK's version, which pages name.
 */
export default function markdownCopiesPlugin(
  siteVersion: string,
): (context: LoadContext) => Plugin {
  return ({ siteDir, siteConfig }) => ({
    name: "mapcairn-markdown-copies",
    postBuild({ outDir }) {
      writeMarkdownFiles(outDir, readSitePages(siteDir), {
        origin: siteConfig.url,
        baseUrl: siteConfig.baseUrl,
        version: siteVersion,
        title: siteConfig.title,
        tagline: siteConfig.tagline,
      });
    },
  });
}
