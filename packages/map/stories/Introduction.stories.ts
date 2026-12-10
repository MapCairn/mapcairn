// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import type { Meta, StoryObj } from "@storybook/web-components-vite";
import * as styles from "../e2e/fixture/fixture.css";

const meta = {
  title: "Introduction",
  tags: ["!autodocs"],
  parameters: { layout: "fullscreen" },
} satisfies Meta;

export default meta;

type Story = StoryObj<typeof meta>;

/** The brand's tagline, as the reference site's catalogue has it (`app.tagline`). */
const TAGLINE = "Mark the way.";

/** What the workbench is for, and where the rules and the guides are. */
const PARAGRAPHS = [
  "A local workbench for the states of the map interface. Primitives draws each primitive in every state it has, from the same code as the component-states fixture the browser tests use. Map element draws a whole map, with its sheet, tools and command palette, over fake services: no network and no map engine.",
  "The Theme toolbar switches between light and dark. The Language toolbar switches the map element's text between English and Afrikaans; the primitives hold English text, so only the Map element stories change. The Accessibility panel runs axe on the story on screen.",
] as const;

/** The documents that hold the rules, as a label and an address. */
const LINKS = [
  {
    label: "DESIGN.md: tokens, layout slots and accessibility contracts",
    href: "https://github.com/MapCairn/mapcairn/blob/main/DESIGN.md",
  },
  {
    label: "The documentation site: guides for using and extending the SDK",
    href: "https://docs.mapcairn.com",
  },
] as const;

/** Makes an element with a class and children. */
function make<Tag extends keyof HTMLElementTagNameMap>(
  tag: Tag,
  className: string,
  ...children: readonly (Node | string)[]
): HTMLElementTagNameMap[Tag] {
  const element = document.createElement(tag);
  element.className = className;
  element.append(...children);
  return element;
}

/** A link to one of the documents. */
function link({ label, href }: (typeof LINKS)[number]): HTMLLIElement {
  const anchor = document.createElement("a");
  anchor.href = href;
  anchor.textContent = label;
  anchor.rel = "noreferrer";
  const item = document.createElement("li");
  item.append(anchor);
  return item;
}

export const Workbench: Story = {
  render: () => {
    const list = document.createElement("ul");
    list.append(...LINKS.map(link));
    return make(
      "main",
      styles.main,
      make("h1", styles.title, "Map element workbench"),
      make("p", styles.prose, TAGLINE),
      ...PARAGRAPHS.map((text) => make("p", styles.prose, text)),
      list,
    );
  },
};
