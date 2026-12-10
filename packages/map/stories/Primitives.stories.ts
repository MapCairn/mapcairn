// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import type { Meta, StoryObj } from "@storybook/web-components-vite";
import {
  type ComponentDemo,
  componentDemo,
} from "../e2e/fixture/ComponentStates";
import type { ComponentName } from "../e2e/fixture/componentNames";
import * as styles from "../e2e/fixture/fixture.css";
import type { PrivateElementTags } from "../src/lit/privateElements";
import { loadPrivateTags } from "./support";

const meta = {
  title: "Primitives",
  tags: ["!autodocs"],
  parameters: { layout: "padded" },
  loaders: [async () => ({ tags: await loadPrivateTags() })],
} satisfies Meta;

export default meta;

type Story = StoryObj<typeof meta>;

/** The demo on screen, released when the next story draws. */
let shown: ComponentDemo | undefined;

/** A story that draws one primitive's states from the fixture. */
function primitive(name: ComponentName): Story {
  return {
    render: (_args, context) => {
      shown?.dispose();
      const tags = context.loaded.tags as PrivateElementTags;
      shown = componentDemo(name, tags);
      return page(shown.element);
    },
  };
}

/** Makes an element with a class and children, which may be text. */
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

/** The fixture page's frame: a main landmark with an h1, and the demo in a section with an h2, so the page passes the page-level checks. */
function page(demo: HTMLElement): HTMLElement {
  const heading = make("h2", styles.title, "Components");
  heading.id = "components-title";
  const section = make("section", styles.section, heading, demo);
  section.setAttribute("aria-labelledby", heading.id);
  return make(
    "main",
    styles.main,
    make("h1", styles.title, "Component states"),
    section,
  );
}

export const IconButton = primitive("IconButton");
export const Button = primitive("Button");
export const StatusMessage = primitive("StatusMessage");
export const Switch = primitive("Switch");
export const Slider = primitive("Slider");
export const SegmentedControl = primitive("SegmentedControl");
export const VisuallyHidden = primitive("VisuallyHidden");
