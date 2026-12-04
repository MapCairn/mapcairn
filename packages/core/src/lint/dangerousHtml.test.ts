// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseSync } from "@swc/core";
import { describe, expect, it } from "vitest";

/**
 * The only markup the page writes as a string is the chrome skeleton, which
 * `chromeSkeletonHtml` escapes word by word (`ChromeSkeleton.test.ts`). Every
 * `dangerouslySetInnerHTML` in `packages/web/src` and `packages/map/src` must
 * take its `__html` straight from a call to `chromeSkeletonHtml(...)`, so text
 * that has not been escaped cannot reach the page through one. The scan reads
 * the syntax tree, not the text. The inline scripts below are the exceptions,
 * each named with why it is safe; a new one fails here until it is.
 */

const SOURCES = ["web", "map"].map((name) =>
  path.resolve(
    path.dirname(fileURLToPath(import.meta.url)),
    `../../../${name}/src`,
  ),
);

/** The one function whose result may be written as markup. */
const ESCAPING_FUNCTION = "chromeSkeletonHtml";

/** Findings that are accepted, by the exact text the scan reports, with why. */
const EXEMPT = new Map<string, string>([
  [
    "product/ProductPage.tsx: __html is MAP_LINK_REDIRECT_SCRIPT",
    "a constant script of this repository, allowed by its hash in the Content-Security-Policy",
  ],
  [
    "product/ProductPage.tsx: __html is COPY_CODE_SCRIPT",
    "a constant script of this repository, allowed by its hash in the Content-Security-Policy",
  ],
  [
    "root.tsx: __html is THEME_BOOTSTRAP_SCRIPT",
    "a constant script of this repository, allowed by its hash in the Content-Security-Policy",
  ],
  [
    "server/Document.tsx: __html is THEME_BOOTSTRAP_SCRIPT",
    "a constant script of this repository, allowed by its hash in the Content-Security-Policy",
  ],
  [
    "server/Document.tsx: __html is a call to jsonLdText",
    "a data block that no browser runs, with every `<`, `>`, `&` and line separator written as a \\u escape by `jsonLdText` (`server/jsonLd.test.ts`), so it cannot close its own element",
  ],
]);

type Node = Record<string, unknown> & { type?: string };

const isNode = (value: unknown): value is Node =>
  typeof value === "object" && value !== null;

function children(node: Node): Node[] {
  return Object.values(node).flatMap((value) => {
    if (Array.isArray(value)) {
      return value.filter(isNode);
    }
    return isNode(value) ? [value] : [];
  });
}

function* walk(node: Node): Generator<Node> {
  yield node;
  for (const child of children(node)) {
    yield* walk(child);
  }
}

/** The `__html` property's value in `{{ __html: value }}`, or null when there is none. */
function htmlValue(attribute: Node): Node | null {
  const container = isNode(attribute.value) ? attribute.value : null;
  const object = isNode(container?.expression) ? container.expression : null;
  if (object?.type !== "ObjectExpression") {
    return null;
  }
  for (const property of Array.isArray(object.properties)
    ? object.properties.filter(isNode)
    : []) {
    const key = isNode(property.key) ? property.key : null;
    if (property.type === "KeyValueProperty" && key?.value === "__html") {
      return isNode(property.value) ? property.value : null;
    }
  }
  return null;
}

/** What the `__html` value is, as the scan words it. */
function describeValue(value: Node | null): string {
  if (value === null) {
    return "an expression";
  }
  if (value.type === "Identifier") {
    return String(value.value);
  }
  const callee = isNode(value.callee) ? value.callee : null;
  if (value.type === "CallExpression" && callee?.type === "Identifier") {
    return `a call to ${String(callee.value)}`;
  }
  return "an expression";
}

/** What is wrong with the markup a file writes as a string, one line each. */
function htmlProblems(
  source: string,
  file: string,
  applyExemptions = true,
): string[] {
  const module = parseSync(source, {
    syntax: "typescript",
    tsx: true,
  }) as unknown as Node;
  const found: string[] = [];
  for (const node of walk(module)) {
    if (
      node.type !== "JSXAttribute" ||
      !isNode(node.name) ||
      node.name.value !== "dangerouslySetInnerHTML"
    ) {
      continue;
    }
    const what = describeValue(htmlValue(node));
    if (what !== `a call to ${ESCAPING_FUNCTION}`) {
      found.push(`${file}: __html is ${what}`);
    }
  }
  return applyExemptions ? found.filter((p) => !EXEMPT.has(p)) : found;
}

function sourceFiles(folder: string): string[] {
  return readdirSync(folder, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(folder, entry.name);
    if (entry.isDirectory()) {
      return sourceFiles(full);
    }
    return /\.tsx$/.test(entry.name) && !/\.test\.tsx$/.test(entry.name)
      ? [full]
      : [];
  });
}

const FILES = SOURCES.flatMap((folder) =>
  sourceFiles(folder).map((full) => ({
    name: path.relative(folder, full).split(path.sep).join("/"),
    text: readFileSync(full, "utf8"),
  })),
);

describe("the markup the page writes as a string", () => {
  it("scans the files it is meant to guard", () => {
    const names = FILES.map(({ name }) => name);
    for (const expected of [
      "server/pages/MapPlaceholder.tsx",
      "root.tsx",
      "product/ProductPage.tsx",
      "server/Brand.tsx",
    ]) {
      expect(names).toContain(expected);
    }
  });

  it.each(FILES.map(({ name, text }) => [name, text]))(
    "%s writes no markup that chromeSkeletonHtml has not escaped",
    (name, text) => {
      expect(htmlProblems(text as string, name as string)).toEqual([]);
    },
  );

  it("keeps each exemption pointing at a finding that is still there", () => {
    const all = new Set(
      FILES.flatMap(({ name, text }) => htmlProblems(text, name, false)),
    );
    for (const exempt of EXEMPT.keys()) {
      expect(all.has(exempt), exempt).toBe(true);
    }
  });
});

/** The module that writes markup it does not escape, which a page must never import as a value. */
const HONO_RAW_MODULE = "hono/html";

/**
 * What a file imports from Hono that writes markup unescaped, one line each:
 * `hono/html` (its `html` tag and `raw` write a string as it is) and `raw`
 * from any other Hono module. A type-only import is fine. `hono/jsx` escapes,
 * and its `dangerouslySetInnerHTML` is held to the scan above.
 */
function honoRawProblems(source: string, file: string): string[] {
  const module = parseSync(source, {
    syntax: "typescript",
    tsx: true,
  }) as unknown as Node;
  const found: string[] = [];
  for (const node of walk(module)) {
    const from = isNode(node.source) ? String(node.source.value) : "";
    if (
      node.type !== "ImportDeclaration" ||
      node.typeOnly === true ||
      !(from === "hono" || from.startsWith("hono/"))
    ) {
      continue;
    }
    if (from === HONO_RAW_MODULE) {
      found.push(`${file}: imports ${from}`);
      continue;
    }
    const specifiers = Array.isArray(node.specifiers)
      ? node.specifiers.filter(isNode)
      : [];
    for (const specifier of specifiers) {
      const named = specifier.imported ?? specifier.local;
      const imported = isNode(named) ? named : null;
      if (specifier.isTypeOnly !== true && imported?.value === "raw") {
        found.push(`${file}: imports raw from ${from}`);
      }
    }
  }
  return found;
}

/** Every source file of the host, tests left out, whatever its extension. */
function hostSourceFiles(folder: string): string[] {
  return readdirSync(folder, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(folder, entry.name);
    if (entry.isDirectory()) {
      return hostSourceFiles(full);
    }
    return /\.tsx?$/.test(entry.name) && !/\.test\.tsx?$/.test(entry.name)
      ? [full]
      : [];
  });
}

const HOST_FILES = hostSourceFiles(SOURCES[0] ?? "").map((full) => ({
  name: path
    .relative(SOURCES[0] ?? "", full)
    .split(path.sep)
    .join("/"),
  text: readFileSync(full, "utf8"),
}));

describe("markup written without escaping through Hono", () => {
  it("scans the host's files, the server's included", () => {
    expect(HOST_FILES.map(({ name }) => name)).toContain("server/render.ts");
  });

  it.each(HOST_FILES.map(({ name, text }) => [name, text]))(
    "%s imports neither hono/html nor raw",
    (name, text) => {
      expect(honoRawProblems(text as string, name as string)).toEqual([]);
    },
  );

  it("fails the html tag and raw from hono/html, in any form of the import", () => {
    for (const source of [
      `import { html } from "hono/html";`,
      `import { raw } from "hono/html";`,
      `import * as h from "hono/html";`,
      `import h from "hono/html";`,
      `import "hono/html";`,
    ]) {
      expect(honoRawProblems(source, "x.ts"), source).toHaveLength(1);
    }
  });

  it("fails raw from another Hono module, renamed or not", () => {
    for (const source of [
      `import { raw } from "hono";`,
      `import { raw as write } from "hono/utils/html";`,
    ]) {
      expect(honoRawProblems(source, "x.ts"), source).toHaveLength(1);
    }
  });

  it("passes type imports, the escaping JSX and an unrelated raw", () => {
    for (const source of [
      `import type { HtmlEscapedString } from "hono/utils/html";`,
      `import { type HtmlEscapedString } from "hono/utils/html";`,
      `import type { raw } from "hono/html";`,
      `import { Hono } from "hono";`,
      `import type { JSX } from "hono/jsx";`,
      `import { raw } from "./raw";`,
    ]) {
      expect(honoRawProblems(source, "x.ts"), source).toEqual([]);
    }
  });
});

describe("the scan itself", () => {
  const page = (html: string) =>
    `export const P = () => <div dangerouslySetInnerHTML={{ __html: ${html} }} />;`;

  it("passes a direct call to chromeSkeletonHtml", () => {
    expect(htmlProblems(page("chromeSkeletonHtml({ copy })"), "x.tsx")).toEqual(
      [],
    );
  });

  it("fails a planted unescaped string, a template and another function", () => {
    for (const html of ["userText", "`<b>${userText}</b>`", "render(copy)"]) {
      expect(htmlProblems(page(html), "x.tsx"), html).toHaveLength(1);
    }
  });

  it("fails an escaped call that is first put in a variable or joined to other text", () => {
    expect(
      htmlProblems(page(`chromeSkeletonHtml({ copy }) + extra`), "x.tsx"),
    ).toHaveLength(1);
    expect(
      htmlProblems(
        `const html = chromeSkeletonHtml({ copy });
         export const P = () => <div dangerouslySetInnerHTML={{ __html: html }} />;`,
        "x.tsx",
      ),
    ).toHaveLength(1);
  });

  it("fails a prop that is not an object with __html", () => {
    expect(
      htmlProblems(
        `export const P = () => <div dangerouslySetInnerHTML={value} />;`,
        "x.tsx",
      ),
    ).toHaveLength(1);
  });

  it("reads each file on its own, so a second use beside a safe one fails", () => {
    const two = `export const P = () => (<>
      <div dangerouslySetInnerHTML={{ __html: chromeSkeletonHtml({ copy }) }} />
      <div dangerouslySetInnerHTML={{ __html: text }} />
    </>);`;
    expect(htmlProblems(two, "x.tsx")).toEqual(["x.tsx: __html is text"]);
  });
});
