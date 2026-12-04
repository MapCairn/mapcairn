// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import "@mapcairn/theme/tokens.css";
import { privateElements } from "../../src/lit/privateElements";
import { componentStates } from "./ComponentStates";
import * as styles from "./fixture.css";

const root = document.getElementById("root");
if (root === null) {
  throw new Error("The fixture page has no root element.");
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

await privateElements.define();
const loaded = privateElements.state();
if (loaded.status !== "ready") {
  throw new Error("The fixture could not load the private elements.");
}

const heading = make("h2", styles.title, "Components");
heading.id = "components-title";
const section = make("section", styles.section, heading);
section.setAttribute("aria-labelledby", "components-title");
section.append(...componentStates(loaded.value));

const main = make(
  "main",
  styles.main,
  make("h1", styles.title, "Component states"),
  make(
    "p",
    styles.prose,
    "Every primitive of the map interface in every state it has, drawn from the package's source. This page exists only for the browser tests in packages/map/e2e.",
  ),
  section,
);
main.dataset.testid = "component-states";
root.replaceChildren(main);
