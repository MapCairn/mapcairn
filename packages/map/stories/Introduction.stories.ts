// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
/// <reference types="vite/client" />
import type { Meta, StoryObj } from "@storybook/web-components-vite";
import logoMark from "../../../docs/brand/logo-mark.svg?raw";
import * as fixture from "../e2e/fixture/fixture.css";
import { inlineSvg } from "./brand/brand";
import * as styles from "./Introduction.css";
import {
  GUIDE_LINKS,
  HEADLINE,
  SHARED_EXAMPLE,
  START_LINKS,
  SUMMARY,
  storyHref,
  TAGLINE,
  TOOLBARS,
} from "./landing";

const meta = {
  title: "Introduction",
  tags: ["!autodocs"],
  parameters: { layout: "fullscreen" },
} satisfies Meta;

export default meta;

type Story = StoryObj<typeof meta>;

/** The master mark file, as text, read at build time. */
const LOGO_MARK: string = logoMark;

/** The width the artwork is drawn at before the stylesheet sizes it to the name. */
const MARK_ARTWORK_WIDTH = 64;

/** Makes an element with a class and children. */
function make<Tag extends keyof HTMLElementTagNameMap>(
  tag: Tag,
  className: string | undefined,
  ...children: readonly (Node | string)[]
): HTMLElementTagNameMap[Tag] {
  const element = document.createElement(tag);
  if (className !== undefined) {
    element.className = className;
  }
  element.append(...children);
  return element;
}

/**
 * The cairn mark, drawn from the master file `docs/brand/logo-mark.svg`, so it
 * follows the brand's geometry. It sits beside the name, so it is hidden from
 * assistive technology; the page's stylesheet paints its stones and halo.
 */
function cairn(): SVGSVGElement {
  const svg = inlineSvg(LOGO_MARK, MARK_ARTWORK_WIDTH);
  svg.setAttribute("class", styles.mark);
  return svg;
}

/** A link to a story, which replaces the whole Storybook page, not only the frame. */
function storyLink(
  label: string,
  id: string,
  globals?: Record<string, string>,
  view?: "docs",
): HTMLAnchorElement {
  const anchor = make("a", styles.link, label);
  anchor.href = storyHref(id, globals, view);
  anchor.target = "_top";
  return anchor;
}

/** A link to a page outside the workbench, which opens in a tab of its own. */
function outsideLink(label: string, href: string): HTMLAnchorElement {
  const anchor = make("a", styles.link, label);
  anchor.href = href;
  anchor.target = "_blank";
  anchor.rel = "noreferrer";
  return anchor;
}

/** A section named by its h2. */
function section(title: string, ...children: readonly Node[]): HTMLElement {
  return make(
    "section",
    fixture.section,
    make("h2", fixture.subTitle, title),
    ...children,
  );
}

/** A bulleted list of items. */
function list(...items: readonly (Node | string)[]): HTMLUListElement {
  return make(
    "ul",
    styles.list,
    ...items.map((item) => make("li", undefined, item)),
  );
}

/** The mark, the name, the tagline and what the workbench is. */
function hero(): HTMLElement {
  return make(
    "header",
    undefined,
    make(
      "div",
      styles.hero,
      cairn(),
      make(
        "div",
        styles.headline,
        make("h1", styles.name, HEADLINE),
        make("p", styles.tagline, TAGLINE),
      ),
    ),
    make("p", styles.summary, SUMMARY),
  );
}

/** One card of the start-here set: a link to a part of the workbench and what is in it. */
function card({
  label,
  id,
  note,
  view,
}: (typeof START_LINKS)[number]): HTMLElement {
  return make(
    "li",
    styles.card,
    storyLink(label, id, undefined, view),
    make("p", styles.note, note),
  );
}

/** The toolbars, and how to share a story in a chosen state. */
function reviewSection(): HTMLElement {
  return section(
    "Review a component",
    make(
      "p",
      fixture.prose,
      "The toolbar above a story changes how it is drawn:",
    ),
    list(...TOOLBARS.map(([name, change]) => `${name}: ${change}.`)),
    make(
      "p",
      fixture.prose,
      "The address keeps those choices, so a link opens the same story in the same state. For example: ",
      storyLink(
        SHARED_EXAMPLE.label,
        SHARED_EXAMPLE.id,
        SHARED_EXAMPLE.globals,
      ),
      ". The Accessibility panel runs axe on the story on screen. The For designers guide has the full list of keys.",
    ),
  );
}

export const Workbench: Story = {
  // A literal: the index reads the name without running this file.
  name: "MapCairn workbench",
  render: () =>
    make(
      "main",
      fixture.main,
      hero(),
      section("Start here", make("ul", styles.cards, ...START_LINKS.map(card))),
      reviewSection(),
      section(
        "Rules and guides",
        list(...GUIDE_LINKS.map(({ label, href }) => outsideLink(label, href))),
      ),
    ),
};
