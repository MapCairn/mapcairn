// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors

/*
 * Queries for the host's page tests, which draw a page's markup into the
 * document and read it as a visitor's browser and assistive technology would:
 * by role and accessible name, by visible text, by test id. They cover the
 * roles and names the pages use, not the whole of ARIA, and they throw as a
 * missing or ambiguous element should, so a test fails with a reason.
 */

/** What a query asks for: a role and, optionally, its name, level and whether to look inside hidden content. */
export interface RoleOptions {
  /** The accessible name, exactly (after whitespace is collapsed) or as a pattern. */
  readonly name?: string | RegExp;
  /** The level of a heading. */
  readonly level?: number;
  /** Looks inside content hidden from assistive technology as well. */
  readonly hidden?: boolean;
}

/** The queries that run inside one element. */
export interface Queries {
  queryAllByRole(role: string, options?: RoleOptions): HTMLElement[];
  getAllByRole(role: string, options?: RoleOptions): HTMLElement[];
  getByRole(role: string, options?: RoleOptions): HTMLElement;
  queryByRole(role: string, options?: RoleOptions): HTMLElement | null;
  queryAllByText(text: string | RegExp): HTMLElement[];
  getAllByText(text: string | RegExp): HTMLElement[];
  getByText(text: string | RegExp): HTMLElement;
  queryByText(text: string | RegExp): HTMLElement | null;
  queryAllByTestId(id: string): HTMLElement[];
  getAllByTestId(id: string): HTMLElement[];
  getByTestId(id: string): HTMLElement;
  queryByTestId(id: string): HTMLElement | null;
}

/** The roles of elements that take their role from the tag alone. */
const TAG_ROLES: Readonly<Record<string, string>> = {
  a: "link",
  area: "link",
  button: "button",
  nav: "navigation",
  main: "main",
  ul: "list",
  ol: "list",
  li: "listitem",
  table: "table",
  tr: "row",
  th: "columnheader",
  td: "cell",
  select: "combobox",
  textarea: "textbox",
  fieldset: "group",
  details: "group",
  dialog: "dialog",
};

/** The input types that are not a text box. */
const INPUT_ROLES: Readonly<Record<string, string>> = {
  radio: "radio",
  checkbox: "checkbox",
  range: "slider",
  button: "button",
  submit: "button",
  reset: "button",
};

/** The tags that are a landmark only when they are not inside sectioning content. */
const SECTION_SCOPED: Readonly<Record<string, string>> = {
  header: "banner",
  footer: "contentinfo",
};

/** The ancestors inside which a header or footer is no landmark. */
const SECTIONING = "article, aside, main, nav, section";

/** The roles that take their name from their content. */
const NAMED_FROM_CONTENT = new Set([
  "link",
  "button",
  "heading",
  "radio",
  "checkbox",
  "switch",
  "listitem",
  "cell",
  "columnheader",
  "row",
]);

const HEADING_TAG = /^h([1-6])$/;

const collapse = (text: string): string => text.replace(/\s+/g, " ").trim();

/** Whether an element, or an ancestor, is hidden from assistive technology. */
function isHidden(element: Element): boolean {
  for (
    let node: Element | null = element;
    node !== null;
    node = node.parentElement
  ) {
    if (
      node.hasAttribute("hidden") ||
      node.getAttribute("aria-hidden") === "true" ||
      /display:\s*none/.test(node.getAttribute("style") ?? "")
    ) {
      return true;
    }
  }
  return false;
}

/** The role of an element: its `role` attribute, else the one its tag carries. */
function roleOf(element: Element): string | null {
  const explicit = element.getAttribute("role")?.split(/\s+/)[0];
  if (explicit) {
    return explicit;
  }
  const tag = element.localName;
  const level = HEADING_TAG.exec(tag);
  if (level) {
    return "heading";
  }
  if (tag === "input") {
    return INPUT_ROLES[element.getAttribute("type") ?? "text"] ?? "textbox";
  }
  if (tag === "img") {
    return element.getAttribute("alt") === "" ? "presentation" : "img";
  }
  if (tag === "section") {
    return accessibleName(element) === "" ? null : "region";
  }
  const scoped = SECTION_SCOPED[tag];
  if (scoped) {
    return element.parentElement?.closest(SECTIONING) ? null : scoped;
  }
  return TAG_ROLES[tag] ?? null;
}

/** The text of an element as a reader gets it, leaving out what is hidden and drawings. */
function readableText(node: Node): string {
  if (node.nodeType === Node.TEXT_NODE) {
    return node.textContent ?? "";
  }
  if (
    !(node instanceof Element) ||
    isHidden(node) ||
    node.localName === "svg"
  ) {
    return "";
  }
  return [...node.childNodes].map(readableText).join(" ");
}

/** The readable text of an element, collapsed, or an empty string for none. */
function readableTextOf(element: Element | null): string {
  return element === null ? "" : collapse(readableText(element));
}

/** The text of the label an input has, by `for` or by wrapping it. */
function labelText(element: Element): string {
  const id = element.getAttribute("id");
  const label =
    (id === null
      ? null
      : element.ownerDocument.querySelector(
          `label[for="${CSS.escape(id)}"]`,
        )) ?? element.closest("label");
  return readableTextOf(label);
}

/** The text of the elements an `aria-labelledby` names. */
function labelledByText(element: Element): string {
  const ids = element.getAttribute("aria-labelledby")?.split(/\s+/) ?? [];
  return collapse(
    ids
      .map((id) => element.ownerDocument.getElementById(id))
      .map((target) => (target === null ? "" : readableText(target)))
      .join(" "),
  );
}

/** The name an element has by its tag: an image's `alt`, a table's caption, a fieldset's legend, an input's label. */
function nameByTag(element: Element): string {
  switch (element.localName) {
    case "img":
    case "area":
      return element.getAttribute("alt") ?? "";
    case "table":
      return readableTextOf(element.querySelector("caption"));
    case "fieldset":
      return readableTextOf(element.querySelector("legend"));
    case "input":
    case "select":
    case "textarea":
      return labelText(element);
    default:
      return "";
  }
}

/**
 * The accessible name of an element: `aria-labelledby`, then `aria-label`,
 * then what its tag gives, then its content for a role that is named from it,
 * then `title`.
 */
export function accessibleName(element: Element): string {
  const labelledBy = labelledByText(element);
  if (labelledBy !== "") {
    return labelledBy;
  }
  const label = element.getAttribute("aria-label");
  if (label !== null && label.trim() !== "") {
    return collapse(label);
  }
  const byTag = nameByTag(element);
  if (byTag !== "") {
    return byTag;
  }
  const role = element.getAttribute("role") ?? roleOfTagOnly(element);
  if (role !== null && NAMED_FROM_CONTENT.has(role)) {
    const content = collapse(readableText(element));
    if (content !== "") {
      return content;
    }
  }
  return collapse(element.getAttribute("title") ?? "");
}

/** The role a tag gives with no `role` attribute and no name test, so a name can be read from content. */
function roleOfTagOnly(element: Element): string | null {
  if (HEADING_TAG.test(element.localName)) {
    return "heading";
  }
  if (element.localName === "input") {
    return INPUT_ROLES[element.getAttribute("type") ?? "text"] ?? "textbox";
  }
  return TAG_ROLES[element.localName] ?? null;
}

/** Whether a name or text matches what was asked for. */
function matches(actual: string, wanted: string | RegExp): boolean {
  return typeof wanted === "string" ? actual === wanted : wanted.test(actual);
}

/** The level of a heading. */
function levelOf(element: Element): number | null {
  const fromAttribute = Number(element.getAttribute("aria-level"));
  if (fromAttribute > 0) {
    return fromAttribute;
  }
  const tag = HEADING_TAG.exec(element.localName);
  return tag?.[1] === undefined ? null : Number(tag[1]);
}

/** The text an element holds in its own text nodes, which is what a text query reads. */
function ownText(element: Element): string {
  return collapse(
    [...element.childNodes]
      .filter((child) => child.nodeType === Node.TEXT_NODE)
      .map((child) => child.textContent ?? "")
      .join(""),
  );
}

/** What a query for something found none or several of says. */
function failure(kind: string, wanted: unknown, found: number): Error {
  const how = found === 0 ? "No element has" : `${found} elements have`;
  return new Error(`${how} the ${kind} ${String(wanted)}`);
}

/** The element a query found, `null` for none, and a failure for more than one. */
function atMostOne(
  found: HTMLElement[],
  kind: string,
  wanted: unknown,
): HTMLElement | null {
  if (found.length > 1) {
    throw failure(kind, wanted, found.length);
  }
  return found[0] ?? null;
}

/** The only element of a list, or a failure that says why not. */
function only(
  found: HTMLElement[],
  kind: string,
  wanted: unknown,
): HTMLElement {
  const element = atMostOne(found, kind, wanted);
  if (element === null) {
    throw failure(kind, wanted, 0);
  }
  return element;
}

/** At least one element, or a failure that says why not. */
function some(
  found: HTMLElement[],
  kind: string,
  wanted: unknown,
): HTMLElement[] {
  if (found.length === 0) {
    throw failure(kind, wanted, 0);
  }
  return found;
}

/** The queries that run inside `root`. */
export function within(root: ParentNode): Queries {
  const all = (selector: string): HTMLElement[] => [
    ...root.querySelectorAll<HTMLElement>(selector),
  ];
  const byRole = (role: string, options: RoleOptions = {}): HTMLElement[] =>
    all("*").filter(
      (element) =>
        roleOf(element) === role &&
        (options.hidden === true || !isHidden(element)) &&
        (options.level === undefined || levelOf(element) === options.level) &&
        (options.name === undefined ||
          matches(accessibleName(element), options.name)),
    );
  const byText = (text: string | RegExp): HTMLElement[] =>
    all("*").filter(
      (element) =>
        !["script", "style"].includes(element.localName) &&
        matches(ownText(element), text),
    );
  const byTestId = (id: string): HTMLElement[] =>
    all(`[data-testid="${CSS.escape(id)}"]`);
  const describeRole = (role: string, options?: RoleOptions): string =>
    `${role}${options === undefined ? "" : ` ${JSON.stringify(options, (_key, value) => (value instanceof RegExp ? String(value) : value))}`}`;

  return {
    queryAllByRole: byRole,
    getAllByRole: (role, options) =>
      some(byRole(role, options), "role", describeRole(role, options)),
    getByRole: (role, options) =>
      only(byRole(role, options), "role", describeRole(role, options)),
    queryByRole: (role, options) =>
      atMostOne(byRole(role, options), "role", describeRole(role, options)),
    queryAllByText: byText,
    getAllByText: (text) => some(byText(text), "text", text),
    getByText: (text) => only(byText(text), "text", text),
    queryByText: (text) => atMostOne(byText(text), "text", text),
    queryAllByTestId: byTestId,
    getAllByTestId: (id) => some(byTestId(id), "test id", id),
    getByTestId: (id) => only(byTestId(id), "test id", id),
    queryByTestId: (id) => atMostOne(byTestId(id), "test id", id),
  };
}

/** The queries over the whole document body, as a visitor sees the page. */
export const screen: Queries = within(document.body);
