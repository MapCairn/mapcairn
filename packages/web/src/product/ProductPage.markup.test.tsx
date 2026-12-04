/** @jsxImportSource hono/jsx */
// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { describe, expect, it } from "vitest";
import { renderFragment } from "../server/render";
import { ProductPage } from "./ProductPage";

/** An attribute's value, except the name of a radio group, which the renderer makes up and nothing reads. */
function attributeValue(node: Element, name: string, value: string): string {
  return node.localName === "input" && name === "name" ? "(group)" : value;
}

/** One element or text node as lines of text, with attributes sorted and the build's class names left out. */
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
    .filter(({ name }) => name !== "class")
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
