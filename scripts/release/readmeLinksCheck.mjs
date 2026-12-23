// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
/**
 * Checks that every link in a published package README resolves, from the
 * working tree and with no network request, because a published README is
 * immutable and a link that rots after it ships cannot be repaired.
 *
 * The READMEs of the SDK packages are held against the tree they name:
 * `blob/main/...` and `tree/main/...` addresses against the file or folder,
 * their `#anchors` against the headings of the file (a folder's README),
 * `docs.mapcairn.org` addresses against the page's Markdown source under
 * `sites/docs/docs` (the site is built from it, and its root page is the one
 * whose front matter declares `slug: /`), a same-page `#anchor` against the
 * README's own headings, and the retired documentation host is refused
 * wherever it appears. A relative link is refused too, because npm's README
 * page has no file to follow it with. Addresses this tree cannot back, such
 * as npmjs.com, shields.io and GitHub's issue and release pages, are left
 * alone. Nothing here is a claim about the network: a link that resolves in
 * the tree can still be wrong online, and the reverse.
 */
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { SDK_PACKAGES } from "../sdkPackages.mjs";

/** The repository's own pages, which a README links to by `blob` and `tree`. */
const REPOSITORY = "https://github.com/MapCairn/mapcairn";
const REPOSITORY_FILES = `${REPOSITORY}/blob/main/`;
const REPOSITORY_FOLDERS = `${REPOSITORY}/tree/main/`;
/** The documentation site, whose pages are built from `sites/docs/docs`. */
const SITE = "https://docs.mapcairn.org";
const SITE_DOCS = "sites/docs/docs";
/** The site's root page, which its front matter pins with `slug: /`. */
export const SITE_HOME = `${SITE_DOCS}/get-started.md`;
/** The documentation host the early releases linked, which now redirects to the site. */
const RETIRED_HOST = "mapcairn.timothybrits.co.za";

const INLINE_LINK = /\]\(([^)\s]+)\)/g;
const DEFINITION_LINK = /^\[[^\]]+\]:\s+(\S+)/g;
/** The address a page's front matter pins, read from the block that opens the file. */
const SLUG = /^---\n(?:(?!---).*\n)*?slug:\s*(\S+)/;
const FENCE = /^\s*```/;
const HEADING = /^#{1,6} /;

/**
 * One link that does not resolve.
 *
 * @typedef {object} LinkFinding
 * @property {string} file The README that holds the link.
 * @property {number} line The line the link sits on, counting from 1.
 * @property {string} target The link's address as the README wrote it.
 * @property {string} reason What does not resolve.
 */

/**
 * The anchors a Markdown text's headings give: lower-cased, everything but
 * letters, digits, spaces, hyphens and underscores dropped, spaces joined
 * with hyphens, which is the anchor both GitHub and the documentation site
 * give a heading. A line inside a fenced code block is not a heading.
 *
 * @param {string} text
 * @returns {string[]}
 */
export function headingAnchors(text) {
  /** @type {string[]} */
  const anchors = [];
  let inFence = false;
  for (const line of text.split(/\r?\n/)) {
    if (FENCE.test(line)) {
      inFence = !inFence;
    } else if (!inFence && HEADING.test(line)) {
      anchors.push(
        line
          .replace(/^#+ /, "")
          .toLowerCase()
          .replace(/[^\p{L}\p{N} _-]/gu, "")
          .replace(/ /g, "-"),
      );
    }
  }
  return anchors;
}

/**
 * Every link target in a Markdown text, with its line. A target inside a
 * fenced code block is code, not a link.
 *
 * @param {string} text
 * @returns {{ target: string, line: number }[]}
 */
function linksOf(text) {
  /** @type {{ target: string, line: number }[]} */
  const links = [];
  let inFence = false;
  text.split(/\r?\n/).forEach((content, index) => {
    if (FENCE.test(content)) {
      inFence = !inFence;
      return;
    }
    if (inFence) {
      return;
    }
    for (const match of content.matchAll(INLINE_LINK)) {
      links.push({ target: match[1] ?? "", line: index + 1 });
    }
    for (const match of content.matchAll(DEFINITION_LINK)) {
      links.push({ target: match[1] ?? "", line: index + 1 });
    }
  });
  return links;
}

/**
 * The problem a `#anchor` has, or undefined when the headings give it.
 *
 * @param {string} anchor The anchor without its `#`, empty when the link has none.
 * @param {string[]} headings
 * @returns {string | undefined}
 */
function anchorProblem(anchor, headings) {
  if (anchor === "" || headings.includes(anchor)) {
    return undefined;
  }
  return `#${anchor} matches no heading`;
}

/**
 * An address path with no slash at its end, which is empty for the root.
 *
 * @param {string} pathname
 * @returns {string}
 */
function withoutTrailingSlash(pathname) {
  return pathname.replace(/\/$/, "");
}

/**
 * The file a documentation-site address is built from. The site serves its
 * pages at the paths the files sit at under `sites/docs/docs`, except a page
 * whose front matter pins its address with `slug`, as the root page's does.
 *
 * @param {string} pathname With the leading slash and no slash at the end.
 * @returns {string}
 */
function sitePageOf(pathname) {
  return pathname === "" ? SITE_HOME : `${SITE_DOCS}${pathname}.md`;
}

/**
 * The finding for a repository address, or undefined when the tree backs it
 * or the address is not one this tree can back (the bare repository, its
 * issues, releases and discussions).
 *
 * @param {string} target
 * @param {(file: string) => boolean} exists
 * @param {(file: string) => string | undefined} readText
 * @returns {string | undefined}
 */
function repositoryProblem(target, exists, readText) {
  const prefix = [REPOSITORY_FILES, REPOSITORY_FOLDERS].find((start) =>
    target.startsWith(start),
  );
  if (prefix === undefined) {
    return undefined;
  }
  const folders = prefix === REPOSITORY_FOLDERS;
  const [pathPart = "", anchor = ""] = target.slice(prefix.length).split("#");
  const file = folders ? `${pathPart}/README.md` : pathPart;
  if (!exists(pathPart)) {
    return folders
      ? "no such folder in the repository"
      : "no such file in the repository";
  }
  return anchorProblem(anchor, headingAnchors(readText(file) ?? ""));
}

/**
 * The finding for an `http` address, or undefined when it resolves or is one
 * this tree cannot back.
 *
 * @param {string} target
 * @param {(file: string) => boolean} exists
 * @param {(file: string) => string | undefined} readText
 * @returns {string | undefined}
 */
function webProblem(target, exists, readText) {
  let url;
  try {
    url = new URL(target);
  } catch {
    return "an address that is not a readable URL";
  }
  if (
    url.hostname === RETIRED_HOST ||
    url.hostname.endsWith(`.${RETIRED_HOST}`)
  ) {
    return `links the retired documentation host ${RETIRED_HOST}, which now serves docs.mapcairn.org`;
  }
  if (url.origin === SITE) {
    const pathname = withoutTrailingSlash(url.pathname);
    const text = readText(sitePageOf(pathname));
    if (text === undefined) {
      return `no page at ${url.pathname} in ${SITE_DOCS}`;
    }
    const served = SLUG.exec(text)?.[1];
    if (served !== undefined && withoutTrailingSlash(served) !== pathname) {
      return `no page at ${url.pathname}: its file is served at ${served}`;
    }
    return anchorProblem(url.hash.slice(1), headingAnchors(text));
  }
  return repositoryProblem(target, exists, readText);
}

/**
 * The problem one link has, or undefined when it resolves.
 *
 * @param {object} input
 * @param {string} input.target
 * @param {string[]} input.selfHeadings The headings of the README the link sits in.
 * @param {(file: string) => boolean} input.exists
 * @param {(file: string) => string | undefined} input.readText
 * @returns {string | undefined}
 */
function problemOf({ target, selfHeadings, exists, readText }) {
  if (target.startsWith("#")) {
    return anchorProblem(target.slice(1), selfHeadings);
  }
  if (/^https?:\/\//.test(target)) {
    return webProblem(target, exists, readText);
  }
  if (/^mailto:/.test(target)) {
    return undefined;
  }
  return "a relative link, which npm's README page cannot follow";
}

/**
 * The findings of the given READMEs, held against a tree.
 *
 * @param {object} input
 * @param {Record<string, string>} input.readmes README paths, repository-relative with forward slashes, and their text.
 * @param {(file: string) => boolean} input.exists Whether the tree holds a file.
 * @param {(file: string) => string | undefined} input.readText A file's text, undefined when it has none.
 * @returns {LinkFinding[]}
 */
export function readmeLinkFindings({ readmes, exists, readText }) {
  return Object.entries(readmes).flatMap(([file, text]) => {
    const selfHeadings = headingAnchors(text);
    return linksOf(text).flatMap(({ target, line }) => {
      const reason = problemOf({ target, selfHeadings, exists, readText });
      return reason === undefined ? [] : [{ file, line, target, reason }];
    });
  });
}

/**
 * The findings for the published packages' READMEs, held against the working
 * tree, with no network request.
 *
 * @param {string} root The repository root.
 * @returns {LinkFinding[]}
 */
export function readmeLinks(root) {
  const readmes = Object.fromEntries(
    SDK_PACKAGES.map((name) => [
      `packages/${name}/README.md`,
      readFileSync(path.join(root, "packages", name, "README.md"), "utf8"),
    ]),
  );
  return readmeLinkFindings({
    readmes,
    exists: (file) => existsSync(path.join(root, file)),
    readText: (file) => {
      try {
        return readFileSync(path.join(root, file), "utf8");
      } catch {
        return undefined;
      }
    },
  });
}
