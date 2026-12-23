// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseSync } from "@swc/core";
import { describe, expect, it } from "vitest";

/**
 * Every address `@mapcairn/map` puts in a link, a frame, a form or the page's
 * location from a value a host or a definition gives goes through a check that
 * names the same value (`isHostLink`, `isSitePath`, `isWebAddress`,
 * `acceptedAddress` or `safeLink`), so a `javascript:` or `data:` address, or `//other.example`, is
 * never live. The scan reads the syntax tree of every `.ts` and `.tsx` file of
 * the package, not the text, so a second link in a file that already checks
 * one is judged on its own. It also bans the other ways to write an address
 * into the page: `setAttribute` of an address attribute, `window.open`, an
 * assignment to `location`, and spread props on an element that takes one. An
 * address bound into a Lit `html` template (`href=${address}`, `.src=${address}`)
 * is judged as a JSX attribute is.
 * A new link that skips the check fails here; the examples at the end prove
 * the scan fails when a check is removed.
 */

const MAP_SOURCE = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../../map/src",
);

/** The attributes that take an address (lower case, which is how they are compared). */
const ADDRESS_ATTRIBUTES = new Set([
  "href",
  "src",
  "action",
  "formaction",
  "poster",
  "data",
  "srcdoc",
  "xlink:href",
]);
/** The elements whose address attributes a spread of props would fill. */
const ADDRESS_ELEMENTS = new Set([
  "a",
  "area",
  "form",
  "iframe",
  "img",
  "embed",
  "object",
  "video",
  "audio",
  "source",
]);
/**
 * The end of the text before a Lit binding that names an attribute or a
 * property (`href=`, `href = `, `.href=`, `href="`, `href="/p/`, `xlink:href=`):
 * the name is captured, and any literal text before the binding is allowed. A
 * name that only ends in an address word (`data-href=`) does not match. The
 * quoted values that are already closed are removed first, so an `href=` that
 * sits inside another attribute's value (`title="see href="`) is not a binding.
 */
const LIT_ADDRESS_BINDING =
  /(?:^|\s)\.?([a-z][\w:-]*)\s*=\s*(?:["'][^"']*|[^\s"'>]*)$/i;
/** The closed quoted values of the text before a binding. */
const CLOSED_QUOTES = /"[^"]*"|'[^']*'/g;
/** The tags that make a template Lit's: `html`, `svg`, and any name that ends in `html`, such as `staticHtml`. */
const LIT_TAG = /^(svg|\w*html)$/i;
/** The functions that decide whether an address may be a link. */
const CHECKS = new Set([
  "isHostLink",
  "isSitePath",
  "isWebAddress",
  "acceptedAddress",
  "safeLink",
]);

/**
 * Findings that are accepted, by the exact text the scan reports, with why
 * each is safe. A finding is exempt on its own: a second one in the same file
 * is not.
 */
const EXEMPT = new Map<string, string>([
  [
    "lit/writeIfChanged.ts: setAttribute of an address attribute",
    "the helper's name parameter is typed as the six attributes the map region writes (`aria-*`, `data-*`), none of which takes an address",
  ],
  [
    "element/createElementClass.ts: setAttribute of an address attribute",
    "the reflecting helper's name parameter is typed as the five attributes the element's properties write (`basemap`, `theme`, `label`, `language`, `tools`), none of which takes an address",
  ],
  [
    "panels/BasemapPicker/BasemapPickerElement.ts: src={loadable} is not checked in its function",
    "an image's `src` never runs script, and a thumbnail is an image address that a basemap definition of the host gives",
  ],
  [
    "browserServices/theme/BrowserThemeSource.ts: setAttribute of an address attribute",
    "it writes the page's `theme-color`, a colour from a fixed table of two, which is not an address",
  ],
]);

type Node = Record<string, unknown> & { type?: string };

const isNode = (value: unknown): value is Node =>
  typeof value === "object" && value !== null;

/** The dotted name of an identifier or member chain, or null for anything else. */
function dotted(node: unknown): string | null {
  if (!isNode(node)) {
    return null;
  }
  switch (node.type) {
    case "Identifier":
      return String(node.value);
    case "ParenthesisExpression":
    case "TsNonNullExpression":
    case "TsAsExpression":
      return dotted(node.expression);
    case "OptionalChainingExpression":
      return dotted(node.base);
    case "MemberExpression": {
      const object = dotted(node.object);
      const property = isNode(node.property) ? node.property : null;
      return object !== null && property?.type === "Identifier"
        ? `${object}.${String(property.value)}`
        : null;
    }
    default:
      return null;
  }
}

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

const FUNCTIONS = new Set([
  "FunctionDeclaration",
  "FunctionExpression",
  "ArrowFunctionExpression",
  "ClassMethod",
  "PrivateMethod",
  "MethodProperty",
]);

/** The first argument of a call to one of the checks, as a dotted name, or null. */
function checkedArgument(node: Node): string | null {
  const callee = isNode(node.callee) ? node.callee : null;
  if (
    node.type !== "CallExpression" ||
    callee?.type !== "Identifier" ||
    !CHECKS.has(String(callee.value))
  ) {
    return null;
  }
  const first = Array.isArray(node.arguments) ? node.arguments[0] : undefined;
  return dotted(isNode(first) ? first.expression : undefined);
}

/** Whether the node is a call to one of the checks, whatever it is given. */
function isCheckCall(node: Node): boolean {
  const callee = isNode(node.callee) ? node.callee : null;
  return (
    node.type === "CallExpression" &&
    callee?.type === "Identifier" &&
    CHECKS.has(String(callee.value))
  );
}

/** Whether the function holds a check of `name`, or declares it from a check. */
function isChecked(scope: Node, name: string): boolean {
  for (const inner of walk(scope)) {
    if (checkedArgument(inner) === name) {
      return true;
    }
    const declared = isNode(inner.id) ? dotted(inner.id) : null;
    if (
      inner.type === "VariableDeclarator" &&
      declared === name &&
      isNode(inner.init) &&
      [...walk(inner.init)].some(isCheckCall)
    ) {
      return true;
    }
  }
  return false;
}

/** The text constants a file declares at its top level, by name. */
function textConstants(module: Node): Map<string, string> {
  const found = new Map<string, string>();
  for (const item of Array.isArray(module.body) ? module.body : []) {
    for (const node of isNode(item) ? walk(item) : []) {
      const init = isNode(node.init) ? node.init : null;
      if (
        node.type === "VariableDeclarator" &&
        init?.type === "StringLiteral" &&
        isNode(node.id)
      ) {
        found.set(String(node.id.value), String(init.value));
      }
    }
  }
  return found;
}

function attributeName(attribute: Node): string {
  const name = isNode(attribute.name) ? attribute.name : null;
  return String(name?.value ?? "").toLowerCase();
}

/** What is wrong with the way a file writes addresses, one line each. */
function addressProblems(
  source: string,
  file: string,
  applyExemptions = true,
): string[] {
  const module = parseSync(source, {
    syntax: "typescript",
    tsx: true,
  }) as unknown as Node;
  const constants = textConstants(module);
  const found: string[] = [];
  const say = (what: string) => found.push(`${file}: ${what}`);

  const element = (node: Node, scope: Node) => {
    const tag = isNode(node.name) ? String(node.name.value ?? "") : "";
    const intrinsic = /^[a-z]/.test(tag);
    for (const attribute of (node.attributes as unknown[]).filter(isNode)) {
      if (attribute.type === "SpreadElement" && ADDRESS_ELEMENTS.has(tag)) {
        say(`a spread of props onto <${tag}>`);
      }
      const attr = attributeName(attribute);
      const value = isNode(attribute.value) ? attribute.value : null;
      if (
        attribute.type !== "JSXAttribute" ||
        !intrinsic ||
        !ADDRESS_ATTRIBUTES.has(attr) ||
        value === null ||
        value.type === "StringLiteral"
      ) {
        continue;
      }
      const name =
        value.type === "JSXExpressionContainer"
          ? dotted(value.expression)
          : null;
      if (name === null || !isChecked(scope, name)) {
        say(
          `${attr}={${name ?? "an expression"}} is not checked in its function`,
        );
      }
    }
  };

  const call = (node: Node, callee: Node) => {
    const first = Array.isArray(node.arguments) ? node.arguments[0] : null;
    const given =
      isNode(first) && isNode(first.expression) ? first.expression : null;
    const attribute =
      given?.type === "StringLiteral"
        ? String(given.value)
        : (constants.get(dotted(given) ?? "") ?? null);
    const property = isNode(callee.property) ? callee.property : null;
    if (
      callee.type === "MemberExpression" &&
      property?.value === "setAttribute" &&
      (attribute === null || ADDRESS_ATTRIBUTES.has(attribute.toLowerCase()))
    ) {
      say("setAttribute of an address attribute");
    }
    const target = dotted(callee);
    if (target && /^(window|globalThis|self)\.open$/.test(target)) {
      say(target);
    }
  };

  /** The address attributes a Lit `html` template binds, as `href=${x}` or `.href="${x}"`. */
  const litTemplate = (node: Node, scope: Node) => {
    const template = isNode(node.template) ? node.template : null;
    const quasis = Array.isArray(template?.quasis)
      ? template.quasis.filter(isNode)
      : [];
    const expressions = Array.isArray(template?.expressions)
      ? template.expressions
      : [];
    expressions.forEach((expression, index) => {
      const before = String(quasis[index]?.raw ?? "");
      const attr = LIT_ADDRESS_BINDING.exec(
        before.replace(CLOSED_QUOTES, ""),
      )?.[1]?.toLowerCase();
      if (attr === undefined || !ADDRESS_ATTRIBUTES.has(attr)) {
        return;
      }
      const name = dotted(expression);
      if (name === null || !isChecked(scope, name)) {
        say(
          `${attr}={${name ?? "an expression"}} is not checked in its function`,
        );
      }
    });
  };

  const visit = (node: Node, scope: Node): void => {
    const here = FUNCTIONS.has(String(node.type)) ? node : scope;
    const tag = isNode(node.tag) ? node.tag : null;
    if (
      node.type === "TaggedTemplateExpression" &&
      tag?.type === "Identifier" &&
      LIT_TAG.test(String(tag.value))
    ) {
      litTemplate(node, here);
    }
    if (node.type === "JSXOpeningElement" && Array.isArray(node.attributes)) {
      element(node, here);
    }
    if (node.type === "CallExpression" && isNode(node.callee)) {
      call(node, node.callee);
    }
    const left =
      node.type === "AssignmentExpression" ? dotted(node.left) : null;
    if (left && /(^|\.)location(\.|$)/.test(left)) {
      say(`an assignment to ${left}`);
    }
    for (const child of children(node)) {
      visit(child, here);
    }
  };
  visit(module, module);
  return applyExemptions ? found.filter((p) => !EXEMPT.has(p)) : found;
}

function sourceFiles(folder: string): string[] {
  return readdirSync(folder, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(folder, entry.name);
    if (entry.isDirectory()) {
      return sourceFiles(full);
    }
    return /\.tsx?$/.test(entry.name) &&
      !/\.test\.tsx?$/.test(entry.name) &&
      !entry.name.endsWith(".d.ts")
      ? [full]
      : [];
  });
}

const FILES = sourceFiles(MAP_SOURCE).map((full) => ({
  name: path.relative(MAP_SOURCE, full).split(path.sep).join("/"),
  text: readFileSync(full, "utf8"),
}));

describe("the addresses the map writes into the page", () => {
  it("scans the files it is meant to guard", () => {
    const names = FILES.map(({ name }) => name);
    for (const expected of [
      "panels/SettingsSection/SettingsSectionElement.ts",
      "panels/HelpSection/HelpSectionElement.ts",
      "chrome/Attribution/CreditsElement.ts",
      "layers/FeatureCardElement.ts",
      "element/mountedMap.ts",
    ]) {
      expect(names).toContain(expected);
    }
  });

  it.each(FILES.map(({ name, text }) => [name, text]))(
    "%s writes no address that is not checked",
    (name, text) => {
      expect(addressProblems(text as string, name as string)).toEqual([]);
    },
  );

  it("keeps each exemption pointing at a finding that is still there", () => {
    // A finding starts with its file's name, so only those files are read
    // again: parsing the whole tree a second time outlasts a busy machine.
    const exempted = FILES.filter(({ name }) =>
      [...EXEMPT.keys()].some((finding) => finding.startsWith(`${name}:`)),
    );
    const all = new Set(
      exempted.flatMap(({ name, text }) => addressProblems(text, name, false)),
    );
    for (const exempt of EXEMPT.keys()) {
      expect(all.has(exempt), exempt).toBe(true);
    }
  });
});

describe("the scan itself", () => {
  const two = (guard: string) => `
    import { isWebAddress } from "./linkAddress";
    export function Credits({ one, two }: { one: string; two: string }) {
      return (
        <ul>
          {isWebAddress(one) ? <a href={one}>one</a> : null}
          ${guard}
        </ul>
      );
    }`;

  it("passes a file whose two links are each checked", () => {
    expect(
      addressProblems(
        two("{isWebAddress(two) ? <a href={two}>two</a> : null}"),
        "x.tsx",
      ),
    ).toEqual([]);
  });

  it("fails the second link of a file whose first link is checked", () => {
    const problems = addressProblems(two("<a href={two}>two</a>"), "x.tsx");
    expect(problems).toHaveLength(1);
    expect(problems[0]).toContain("href={two}");
  });

  it("takes a variable that is declared from a check, and nothing else", () => {
    const declared = `
      export function A({ value }: { value: string }) {
        const safe = isWebAddress(value) ? value : null;
        return <a href={safe}>x</a>;
      }`;
    expect(addressProblems(declared, "x.tsx")).toEqual([]);
    expect(
      addressProblems(
        declared.replace("isWebAddress(value)", "value"),
        "x.tsx",
      ),
    ).toHaveLength(1);
  });

  it("fails a check of another value, and a check in another function", () => {
    expect(
      addressProblems(
        `export function A({ a, b }) { return isWebAddress(a) ? <a href={b}>x</a> : null; }`,
        "x.tsx",
      ),
    ).toHaveLength(1);
    expect(
      addressProblems(
        `function ok(v) { return isWebAddress(v); }
         export function A({ v }) { return <a href={v}>x</a>; }`,
        "x.tsx",
      ),
    ).toHaveLength(1);
  });

  it.each([
    ["src of an image", "<img src={value} />"],
    ["action of a form", "<form action={value} />"],
    ["formAction of a button", "<button formAction={value} />"],
    ["a spread onto an anchor", "<a {...props}>x</a>"],
  ])("fails %s", (_why, jsx) => {
    expect(
      addressProblems(
        `export function A({ value, props }) { return ${jsx}; }`,
        "x.tsx",
      ),
    ).toHaveLength(1);
  });

  it.each([
    ["setAttribute of href", `element.setAttribute("href", value);`],
    ["setAttribute of src", `element.setAttribute("SRC", value);`],
    ["setAttribute of srcdoc", `element.setAttribute("srcdoc", value);`],
    [
      "setAttribute of a name it cannot read",
      `element.setAttribute(name, value);`,
    ],
    ["window.open", `window.open(value);`],
    ["an assignment to location", `location = value;`],
    ["an assignment to location.href", `window.location.href = value;`],
  ])("fails %s in a .ts file", (_why, code) => {
    expect(
      addressProblems(`export function f() { ${code} }`, "x.ts"),
    ).toHaveLength(1);
  });

  it("allows setAttribute of a name that takes no address", () => {
    expect(
      addressProblems(
        `export function f() { element.setAttribute("data-tour-highlight", "true"); }`,
        "x.ts",
      ),
    ).toEqual([]);
  });

  it("fails when the credit link's check is removed from the file that also checks its About link", () => {
    const real = FILES.find(
      ({ name }) => name === "chrome/Attribution/CreditsElement.ts",
    );
    const text = real?.text ?? "";
    expect(addressProblems(text, "CreditsElement.ts")).toEqual([]);
    const broken = text.replace(
      "href !== undefined && isWebAddress(href)",
      "href !== undefined",
    );
    expect(broken).not.toBe(text);
    expect(addressProblems(broken, "CreditsElement.ts")).toHaveLength(1);
  });

  it("fails when a check is removed from a real file that has two links", () => {
    const real = FILES.find(
      ({ name }) => name === "panels/HelpSection/HelpSectionElement.ts",
    );
    expect(real).toBeDefined();
    const text = real?.text ?? "";
    expect(
      (text.match(/<a\b/g) ?? []).length,
      "the file has two links",
    ).toBeGreaterThanOrEqual(2);
    expect(addressProblems(text, "HelpSectionElement.ts")).toEqual([]);
    const broken = text.replace(
      "isWebAddress(about.link.href)",
      "Boolean(about.link.href)",
    );
    expect(broken).not.toBe(text);
    expect(addressProblems(broken, "HelpSectionElement.ts")).toHaveLength(1);
  });
});

describe("the scan of Lit templates", () => {
  const draw = (check: string, attribute: string) =>
    `
    export class Links {
      render() {
        const { address } = this;
        return ${check} ? html\`<a \${attribute}\${address}>x</a>\` : null;
      }
    }`.replace("${attribute}", attribute);

  it("passes a link in an html template whose address is checked in its function", () => {
    expect(
      addressProblems(draw("isWebAddress(address)", "href="), "x.ts"),
    ).toEqual([]);
  });

  it("fails a link in an html template whose address is not checked", () => {
    const problems = addressProblems(draw("Boolean(address)", "href="), "x.ts");
    expect(problems).toHaveLength(1);
    expect(problems[0]).toContain("href={address}");
  });

  it.each([
    ["a quoted attribute", `href="`],
    ["a property binding", ".href="],
    ["an image source", "src="],
    ["an upper case name", "HREF="],
  ])("fails %s that is not checked", (_why, attribute) => {
    expect(
      addressProblems(draw("Boolean(address)", attribute), "x.ts"),
    ).toHaveLength(1);
  });

  it("fails an address that is not a plain name", () => {
    expect(
      addressProblems(
        "export const x = (a) => html`<a href=${a + b}>x</a>`;",
        "x.ts",
      ),
    ).toHaveLength(1);
  });

  it("reads each address of a template on its own", () => {
    expect(
      addressProblems(
        "export function f(a, b) { return isWebAddress(a) ? html`<a href=${a}>x</a><a href=${b}>y</a>` : null; }",
        "x.ts",
      ),
    ).toHaveLength(1);
  });

  it("ignores an attribute that only ends in an address name, and a template with no address", () => {
    expect(
      addressProblems(
        "export const x = (a) => html`<div data-href=${a} class=${a}>x</div>`;",
        "x.ts",
      ),
    ).toEqual([]);
  });

  it.each([
    ["spaces around the equals sign", "href = "],
    ["a literal prefix before the binding", `href="/p/`],
    ["a single-quoted prefix", `href='/p/`],
    ["an xlink address", "xlink:href="],
    ["an upper case xlink address", "XLINK:HREF="],
  ])("fails %s that is not checked", (_why, attribute) => {
    expect(
      addressProblems(draw("Boolean(address)", attribute), "x.ts"),
    ).toHaveLength(1);
  });

  it.each([["svg"], ["staticHtml"], ["unsafeHTML"]])(
    "reads a template tagged %s as it reads one tagged html",
    (tag) => {
      const source = `export const x = (a) => ${tag}\`<a href=\${a}>x</a>\`;`;
      expect(addressProblems(source, "x.ts")).toHaveLength(1);
      expect(
        addressProblems(
          `export function f(a) { return isWebAddress(a) ? ${tag}\`<a href=\${a}>x</a>\` : null; }`,
          "x.ts",
        ),
      ).toEqual([]);
    },
  );

  it("does not read a template tagged with another name", () => {
    expect(
      addressProblems(
        "export const x = (a) => css`<a href=${a}>x</a>`;",
        "x.ts",
      ),
    ).toEqual([]);
  });

  it("ignores a prefixed value that names no address attribute", () => {
    expect(
      addressProblems(
        `export const x = (a) => html\`<div title="see href=\${a}">x</div>\`;`,
        "x.ts",
      ),
    ).toEqual([]);
  });

  it("ignores a template that is not tagged html", () => {
    expect(
      addressProblems("export const x = (a) => `<a href=${a}>x</a>`;", "x.ts"),
    ).toEqual([]);
  });
});
