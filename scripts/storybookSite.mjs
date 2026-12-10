// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { createHash } from "node:crypto";
import {
  cpSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { isEntryPoint } from "./entryPoint.mjs";
import { HEALTH_BODY } from "./healthBody.mjs";

/**
 * Assembles and checks the folder the Storybook Worker serves
 * (`sites/storybook/cloudflare.config.ts`): the output of `pnpm run
 * storybook:build`, plus the files the Worker needs and the build does not
 * write (`health`, `robots.txt` and `_headers`). The Worker has no code, so
 * these files are its whole behaviour, and `verifySite` fails the build when
 * one is missing or differs from what this module writes.
 *
 *   node scripts/storybookSite.mjs [storybook build folder] [output folder]
 */

const ROOT = fileURLToPath(new URL("..", import.meta.url));

/** Where `pnpm run storybook:build` writes the static Storybook. */
export const STORYBOOK_BUILD = path.join(
  ROOT,
  "packages",
  "map",
  "storybook-static",
);

/** The folder the Worker serves; `sites/storybook/package.json` deploys it. */
export const SITE_BUILD = path.join(ROOT, "sites", "storybook", "build");

/**
 * The `robots.txt` body. It allows crawling on purpose: a crawler that is
 * disallowed never fetches a page, so it never reads the `X-Robots-Tag:
 * noindex, nofollow` header `_headers` sends, and a search engine can still
 * list the bare URL. The header is what keeps the workbench out of the index.
 */
export const ROBOTS_BODY = "User-agent: *\nAllow: /\n";

/**
 * The two origins the zone's cookieless Cloudflare Web Analytics script and
 * beacon use, the same two the reference host and the documentation site allow
 * (`PRIVACY.md`, "Analytics"). The script is injected into proxied HTML by the
 * zone, so no page carries it in code.
 */
const PAGE_COUNT_SCRIPT = "https://static.cloudflareinsights.com";
const PAGE_COUNT_BEACON = "https://cloudflareinsights.com";

/** A year, in seconds, for files whose names carry a content hash. */
const IMMUTABLE_SECONDS = 31536000;

/** The two pages every Storybook build has: the manager and the story preview. */
const REQUIRED_PAGES = ["index.html", "iframe.html"];

/** The files the build adds to Storybook's output. */
const HEALTH_FILE = "health";
const ROBOTS_FILE = "robots.txt";
const HEADERS_FILE = "_headers";

/**
 * Every file under a folder, as a path relative to it with forward slashes, in
 * sorted order.
 *
 * @param {string} folder The folder to list.
 * @returns {string[]}
 */
function filesUnder(folder) {
  return readdirSync(folder, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) =>
      path
        .relative(folder, path.join(entry.parentPath, entry.name))
        .split(path.sep)
        .join("/"),
    )
    .sort();
}

/** The attributes of a start tag: anything but `>`, except inside a quoted value. */
const TAG_ATTRIBUTES = `(?:[^>"']|"[^"]*"|'[^']*')*`;

/**
 * The value of one attribute in the text of a start tag's attributes, quoted
 * either way or not at all, or `undefined` when it has none. The name must
 * start the text or follow a space, so `data-src` is not `src`.
 *
 * @param {string} attributes The attribute text of a start tag.
 * @param {string} name The attribute name.
 * @returns {string | undefined}
 */
function attributeValue(attributes, name) {
  const match = new RegExp(
    `(?:^|\\s)${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s"'>]+))`,
    "i",
  ).exec(attributes);
  return match?.[1] ?? match?.[2] ?? match?.[3];
}

/**
 * The `sha256-` hash of each inline script in a page, in the form a
 * Content-Security-Policy `script-src` takes. A script with a `src` is a file
 * the policy allows by origin, and an empty one is skipped.
 *
 * @param {string} html The page.
 * @returns {string[]}
 */
export function inlineScriptHashes(html) {
  const hashes = [];
  for (const [, attributes, body] of html.matchAll(
    new RegExp(
      `<script\\b(${TAG_ATTRIBUTES})>([\\s\\S]*?)<\\/script[^>]*>`,
      "gi",
    ),
  )) {
    if (
      attributeValue(attributes ?? "", "src") !== undefined ||
      (body ?? "").trim() === ""
    ) {
      continue;
    }
    hashes.push(
      `sha256-${createHash("sha256")
        .update(body ?? "")
        .digest("base64")}`,
    );
  }
  return hashes;
}

/**
 * The workbench's Content-Security-Policy. Everything comes from the same
 * origin except the two page count origins above, which are allowed exactly
 * as the documentation site allows them (`script-src` and `connect-src`) and
 * nothing wider. The manager and the preview carry a few
 * inline scripts that Storybook writes (its feature list and its module
 * imports), allowed one by one by hash, so `script-src` has no
 * `'unsafe-inline'` and no `'unsafe-eval'`. The manager's UI library and the
 * stories' styles inject style elements at run time, so `style-src` allows
 * inline style (checked: with `style-src 'self'` the manager and the preview
 * lose their styles); that is the one place this policy is looser than the
 * documentation site's. Images, fonts and workers need nothing beyond the
 * same origin (checked in a browser, with the stories and the accessibility
 * panel). The preview is the manager's same-origin frame, so
 * `frame-src` and `frame-ancestors` are `'self'`.
 *
 * @param {readonly string[]} scriptHashes `sha256-` hashes of the inline scripts.
 * @returns {string}
 */
export function buildContentSecurityPolicy(scriptHashes) {
  const hashes = [...new Set(scriptHashes)].sort();
  return [
    "default-src 'self'",
    `script-src ${["'self'", ...hashes.map((hash) => `'${hash}'`), PAGE_COUNT_SCRIPT].join(" ")}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self'",
    "font-src 'self'",
    `connect-src 'self' ${PAGE_COUNT_BEACON} ${PAGE_COUNT_SCRIPT}`,
    "worker-src 'self'",
    "frame-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'none'",
    "frame-ancestors 'self'",
  ].join("; ");
}

/**
 * The text of the Worker's `_headers` file: the documentation site's security
 * headers with the policy above, `X-Frame-Options: SAMEORIGIN` (the preview
 * runs in a same-origin frame; the documentation site uses `DENY`), a
 * `noindex` header on every response, a year's cache for the hashed build
 * assets only, and a JSON type and no caching for `/health`.
 *
 * @param {readonly string[]} scriptHashes Hashes of the inline scripts the pages carry.
 * @returns {string}
 */
export function buildHeadersFile(scriptHashes) {
  return `/*
  X-Content-Type-Options: nosniff
  X-Frame-Options: SAMEORIGIN
  X-Robots-Tag: noindex, nofollow
  Referrer-Policy: strict-origin-when-cross-origin
  Permissions-Policy: geolocation=(), camera=(), microphone=(), interest-cohort=(), browsing-topics=()
  Cross-Origin-Opener-Policy: same-origin
  Cross-Origin-Resource-Policy: same-origin
  Strict-Transport-Security: max-age=31536000; includeSubDomains; preload
  Content-Security-Policy: ${buildContentSecurityPolicy(scriptHashes)}

/assets/*
  Cache-Control: public, max-age=${IMMUTABLE_SECONDS}, immutable

/health
  Content-Type: application/json
  Cache-Control: no-store
`;
}

/**
 * The inline script hashes of every page in a folder, so the policy allows
 * exactly the scripts the pages carry.
 *
 * @param {string} folder The site folder.
 * @returns {string[]}
 */
function pageScriptHashes(folder) {
  return filesUnder(folder)
    .filter((file) => file.endsWith(".html"))
    .flatMap((file) =>
      inlineScriptHashes(readFileSync(path.join(folder, file), "utf8")),
    );
}

/**
 * Whether a URL goes to another origin (a scheme and host, or a
 * protocol-relative one).
 *
 * @param {string | undefined} url
 * @returns {url is string}
 */
function isExternal(url) {
  return url !== undefined && /^(?:[a-z][a-z0-9+.-]*:)?\/\//i.test(url);
}

/**
 * The attributes each element loads or submits to, by element name. A `link`
 * is a load only for the relations in `LOADING_LINK`.
 *
 * @type {Readonly<Record<string, readonly string[]>>}
 */
const LOADING_ATTRIBUTES = {
  script: ["src"],
  link: ["href"],
  img: ["src", "srcset"],
  source: ["src", "srcset"],
  video: ["src"],
  audio: ["src"],
  iframe: ["src"],
  object: ["data"],
  embed: ["src"],
  base: ["href"],
  form: ["action"],
};

/** The `link` relations that fetch a resource. */
const LOADING_LINK = /stylesheet|preload|modulepreload|icon/i;

/**
 * The URLs in an attribute value: the value itself, or for `srcset` the URL
 * of each comma-separated candidate.
 *
 * @param {string} name The attribute name.
 * @param {string} value The attribute value.
 * @returns {string[]}
 */
function urlsIn(name, value) {
  if (name !== "srcset") {
    return [value];
  }
  return value
    .split(",")
    .map((candidate) => candidate.trim().split(/\s+/)[0] ?? "");
}

/**
 * The URLs a page or stylesheet loads from another origin: script sources,
 * stylesheet, preload and icon links, image, media, frame, `object` and
 * `embed` sources (`srcset` included), `<base href>`, `<form action>`,
 * `@import` and CSS `url()`. A link (`<a href>`) is not a load, and neither is
 * an XML namespace, which is text and not a request.
 *
 * This is a heuristic over text, not an HTML parser: it reads quoted and
 * unquoted attribute values but not a URL built by a script or taken from
 * markup it cannot see. The Content-Security-Policy in `_headers` is the
 * backstop that stops a browser loading from another origin.
 *
 * @param {string} text The text of an HTML page or a stylesheet.
 * @returns {string[]}
 */
export function externalLoads(text) {
  const found = [];
  for (const [, element, attributes] of text.matchAll(
    new RegExp(
      `<(${Object.keys(LOADING_ATTRIBUTES).join("|")})\\b(${TAG_ATTRIBUTES})>`,
      "gi",
    ),
  )) {
    const name = (element ?? "").toLowerCase();
    if (
      name === "link" &&
      !LOADING_LINK.test(attributeValue(attributes ?? "", "rel") ?? "")
    ) {
      continue;
    }
    for (const attribute of LOADING_ATTRIBUTES[name] ?? []) {
      const value = attributeValue(attributes ?? "", attribute);
      if (value !== undefined) {
        found.push(...urlsIn(attribute, value));
      }
    }
  }
  for (const [, url] of text.matchAll(
    /@import\s+(?:url\(\s*)?["']?([^"')\s]+)/gi,
  )) {
    found.push(url);
  }
  for (const [, url] of text.matchAll(/\burl\(\s*["']?([^"')\s]+)/gi)) {
    found.push(url);
  }
  return [...new Set(found.filter(isExternal))];
}

/**
 * Copies the Storybook build into the output folder, replacing what an earlier
 * run left, and writes `health`, `robots.txt` and `_headers` beside it.
 *
 * @param {string} source The folder `storybook build` wrote.
 * @param {string} output The folder the Worker serves.
 */
export function assembleSite(source, output) {
  if (!existsSync(path.join(source, REQUIRED_PAGES[0] ?? ""))) {
    throw new Error(
      `${source} has no Storybook build. Run \`pnpm run storybook:build\` first.`,
    );
  }
  rmSync(output, { recursive: true, force: true });
  mkdirSync(output, { recursive: true });
  cpSync(source, output, { recursive: true });
  writeFileSync(path.join(output, HEALTH_FILE), HEALTH_BODY);
  writeFileSync(path.join(output, ROBOTS_FILE), ROBOTS_BODY);
  writeFileSync(
    path.join(output, HEADERS_FILE),
    buildHeadersFile(pageScriptHashes(output)),
  );
}

/**
 * Reads a file of the site, or `undefined` when it does not exist.
 *
 * @param {string} folder
 * @param {string} name
 * @returns {string | undefined}
 */
function readIfPresent(folder, name) {
  const file = path.join(folder, name);
  return existsSync(file) ? readFileSync(file, "utf8") : undefined;
}

/**
 * Checks a folder the Worker would serve and returns what is wrong with it:
 * a missing manager or preview page, a `health` that is not the liveness
 * answer, a `robots.txt` that is not the one this module writes, a `_headers`
 * that is not the one this module writes for the scripts the pages carry (so
 * a changed inline script cannot be blocked silently, and no header can be
 * weakened by hand), and any page or stylesheet that loads from another origin.
 *
 * @param {string} folder The folder the Worker serves.
 * @returns {string[]} One line for each problem.
 */
export function verifySite(folder) {
  const findings = [];
  for (const page of REQUIRED_PAGES) {
    if (!existsSync(path.join(folder, page))) {
      findings.push(`${page} is missing.`);
    }
  }
  if (readIfPresent(folder, HEALTH_FILE) !== HEALTH_BODY) {
    findings.push("health is missing or is not the liveness answer.");
  }
  if (readIfPresent(folder, ROBOTS_FILE) !== ROBOTS_BODY) {
    findings.push(
      "robots.txt is missing or is not the one this build writes (it must allow crawling, so the noindex header is read).",
    );
  }
  if (
    readIfPresent(folder, HEADERS_FILE) !==
    buildHeadersFile(pageScriptHashes(folder))
  ) {
    findings.push(
      "_headers is missing or is not the file this build writes for the scripts the pages carry.",
    );
  }
  for (const file of filesUnder(folder)) {
    if (!/\.(?:html|css)$/.test(file)) {
      continue;
    }
    for (const url of externalLoads(
      readFileSync(path.join(folder, file), "utf8"),
    )) {
      findings.push(`${file} loads ${url} from another origin.`);
    }
  }
  return findings;
}

/**
 * The command: assembles the site, checks it and reports.
 *
 * @param {readonly string[]} argv The optional Storybook build and output folders.
 * @param {(line: string) => void} log Where the report goes.
 * @returns {number} The exit code.
 */
export function main(argv, log) {
  const [source = STORYBOOK_BUILD, output = SITE_BUILD] = argv;
  try {
    assembleSite(source, output);
  } catch (error) {
    log(error instanceof Error ? error.message : String(error));
    return 1;
  }
  const findings = verifySite(output);
  if (findings.length > 0) {
    findings.forEach(log);
    return 1;
  }
  log(
    `Storybook site assembled and checked: ${filesUnder(output).length} files in ${path.relative(ROOT, output) || output}.`,
  );
  return 0;
}

if (isEntryPoint(import.meta.url)) {
  process.exitCode = main(process.argv.slice(2), (line) => console.log(line));
}
