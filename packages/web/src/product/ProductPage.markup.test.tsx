/** @jsxImportSource hono/jsx */
// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { describe, expect, it } from "vitest";
import { renderFragment } from "../server/render";
import { ProductPage } from "./ProductPage";

/** The build's hash at the end of a class name, which `Style_key__hash` carries after the module and the export it names. */
const CLASS_HASH = /__[a-z0-9]+$/;

/** A class list as the style modules' export names, sorted, so a wrong class fails and a new hash does not. */
function classNames(value: string): string {
  return value
    .split(/\s+/)
    .filter((name) => name !== "")
    .map((name) => name.replace(CLASS_HASH, ""))
    .sort()
    .join(" ");
}

/** An attribute's value, except the name of a radio group, which the renderer makes up and nothing reads. */
function attributeValue(node: Element, name: string, value: string): string {
  if (name === "class") {
    return classNames(value);
  }
  return node.localName === "input" && name === "name" ? "(group)" : value;
}

/** One element or text node as lines of text, with attributes sorted and class names reduced to their style module and export. */
function lines(node: Node, depth: number): string[] {
  const pad = "  ".repeat(depth);
  if (node.nodeType === Node.TEXT_NODE) {
    const text = node.textContent ?? "";
    return text.trim() === "" ? [] : [`${pad}${JSON.stringify(text)}`];
  }
  if (!(node instanceof Element)) {
    return [];
  }
  const attributes = [...node.attributes]
    .map(
      ({ name, value }) =>
        `${name}=${JSON.stringify(attributeValue(node, name, value))}`,
    )
    .sort();
  return [
    `${pad}<${node.localName}${attributes.map((a) => ` ${a}`).join("")}>`,
    ...[...node.childNodes].flatMap((child) => lines(child, depth + 1)),
  ];
}

/** The page's markup as text, so only the elements, attributes and words remain. */
function markup(html: string): string {
  const container = document.createElement("div");
  container.innerHTML = html;
  container.normalize();
  return `${lines(container, 0).slice(1).join("\n")}\n`;
}

describe("the product page's markup", () => {
  it("keeps every element, attribute and word it had before the page moved to the Worker", async () => {
    const html = await renderFragment(
      <ProductPage release={{ version: "0.3.0", date: "2026-12-01" }} />,
    );
    await expect(markup(html)).toMatchFileSnapshot("./ProductPage.snap.txt");
  });
});
