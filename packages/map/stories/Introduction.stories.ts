// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import type { Meta, StoryObj } from "@storybook/web-components-vite";
import * as fixture from "../e2e/fixture/fixture.css";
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

/** The SVG namespace, which `createElementNS` needs. */
const SVG_NAMESPACE = "http://www.w3.org/2000/svg";

/**
 * The cairn's four stones, from `docs/brand/logo-mark.svg`: the points of each
 * stone and where it is moved to. Each is drawn twice, a halo under the stone,
 * so a thin line of the page colour shows between stones.
 */
const STONES = [
  {
    points: "80,430 96,384 150,368 330,376 410,372 436,420 410,452 110,456",
    move: "0 0",
  },
  {
    points: "206,350 192,306 230,274 322,258 378,274 396,316 380,352",
    move: "0 0",
  },
  {
    points: "166,238 152,208 184,182 290,176 318,200 310,238",
    move: "20 14",
  },
  {
    points: "240,150 232,122 262,104 312,110 330,136 316,156",
    move: "-8 22",
  },
] as const;

/** The stroke widths of the halo and the stone, in the mark's own units. */
const HALO_STROKE = "30";
const STONE_STROKE = "16";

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

/** One polygon of the mark, with its class and stroke width. */
function polygon(
  points: string,
  className: string,
  strokeWidth: string,
): SVGPolygonElement {
  const shape = document.createElementNS(SVG_NAMESPACE, "polygon");
  shape.setAttribute("class", className);
  shape.setAttribute("points", points);
  shape.setAttribute("stroke-width", strokeWidth);
  return shape;
}

/** The cairn mark. It sits beside the name, so it is hidden from assistive technology. */
function cairn(): SVGSVGElement {
  const svg = document.createElementNS(SVG_NAMESPACE, "svg");
  svg.setAttribute("class", styles.mark);
  svg.setAttribute("viewBox", "56 56 400 392");
  svg.setAttribute("aria-hidden", "true");
  svg.setAttribute("focusable", "false");
  const group = document.createElementNS(SVG_NAMESPACE, "g");
  group.setAttribute("transform", "translate(0 -35)");
  group.setAttribute("stroke-linejoin", "round");
  for (const { points, move } of STONES) {
    const stone = document.createElementNS(SVG_NAMESPACE, "g");
    stone.setAttribute("transform", `translate(${move})`);
    stone.append(
      polygon(points, styles.halo, HALO_STROKE),
      polygon(points, styles.stone, STONE_STROKE),
    );
    group.append(stone);
  }
  svg.append(group);
  return svg;
}

/** A link to a story, which replaces the whole Storybook page, not only the frame. */
function storyLink(
  label: string,
  id: string,
  globals?: Record<string, string>,
): HTMLAnchorElement {
  const anchor = make("a", styles.link, label);
  anchor.href = storyHref(id, globals);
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
function card({ label, id, note }: (typeof START_LINKS)[number]): HTMLElement {
  return make(
    "li",
    styles.card,
    storyLink(label, id),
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
      ". The Accessibility panel runs axe on the story on screen.",
    ),
  );
}

/** What to open first, for someone judging the design rather than building it. */
function designerSection(): HTMLElement {
  return section(
    "For designers and UX engineers",
    list(
      "Open Foundations first: each page draws the design tokens the SDK ships, in both themes.",
      "Then walk a tool or a panel at 200 percent text, right to left and with reduced motion.",
      "Primitives shows each control in every state, so two states can be compared side by side.",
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
      designerSection(),
      section(
        "Rules and guides",
        list(...GUIDE_LINKS.map(({ label, href }) => outsideLink(label, href))),
      ),
    ),
};
