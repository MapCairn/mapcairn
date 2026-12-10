// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
/**
 * The frame every foundations page shares: a main landmark with one h1 and a
 * sentence of use, sections with an h2, and tables with a caption and column
 * headers. Plain DOM, as the other stories are.
 */
import * as fixture from "../../e2e/fixture/fixture.css";
import * as styles from "./Foundations.css";

/** Something a cell, a section or a page holds: an element or text. */
export type Content = Node | string;

/** Makes an element with a class and children, which may be text. */
export function make<Tag extends keyof HTMLElementTagNameMap>(
  tag: Tag,
  className: string | undefined,
  ...children: readonly Content[]
): HTMLElementTagNameMap[Tag] {
  const element = document.createElement(tag);
  if (className !== undefined) {
    element.className = className;
  }
  element.append(...children);
  return element;
}

/** The number the next heading id takes, so two sections never share one. */
let headings = 0;

/** A section named by its h2, so it is a landmark region of its own. */
export function section(
  title: string,
  ...children: readonly Content[]
): HTMLElement {
  headings += 1;
  const heading = make("h2", fixture.subTitle, title);
  heading.id = `foundations-heading-${headings}`;
  const region = make("section", fixture.section, heading, ...children);
  region.setAttribute("aria-labelledby", heading.id);
  return region;
}

/** A page: its h1, a sentence of use, and its sections. */
export function page(
  title: string,
  intro: string,
  ...sections: readonly HTMLElement[]
): HTMLElement {
  return make(
    "main",
    fixture.main,
    make("h1", fixture.title, title),
    make("p", fixture.prose, intro),
    ...sections,
  );
}

/** A table of tokens: its caption, its column headings and its rows. */
export interface TableSpec {
  /** What the table lists, read before its rows and as the name of its scroll region. */
  readonly caption: string;
  /** One heading for each column. */
  readonly headers: readonly string[];
  /** The rows. The first cell of each is the row's heading. */
  readonly rows: readonly (readonly Content[])[];
}

/** A table in a focusable, labelled region, so a wide one scrolls with the keyboard. */
export function dataTable({ caption, headers, rows }: TableSpec): HTMLElement {
  const head = make(
    "tr",
    undefined,
    ...headers.map((name) => {
      const cell = make("th", undefined, name);
      cell.scope = "col";
      return cell;
    }),
  );
  const body = rows.map((cells) => {
    const [first, ...rest] = cells;
    const heading = make("th", undefined, first ?? "");
    heading.scope = "row";
    return make(
      "tr",
      undefined,
      heading,
      ...rest.map((cell) => make("td", styles.value, cell)),
    );
  });
  const table = make(
    "table",
    styles.table,
    make("caption", undefined, caption),
    make("thead", undefined, head),
    make("tbody", undefined, ...body),
  );
  const region = make("div", styles.scroller, table);
  region.setAttribute("role", "region");
  region.setAttribute("aria-label", caption);
  region.tabIndex = 0;
  return region;
}

/** A sample block that carries no text of its own: it is for the eye, and the row's cells name it. */
export function sample(
  className: string,
  ...children: readonly Content[]
): HTMLElement {
  const element = make("span", className, ...children);
  element.dataset.sample = "";
  element.setAttribute("aria-hidden", "true");
  return element;
}
