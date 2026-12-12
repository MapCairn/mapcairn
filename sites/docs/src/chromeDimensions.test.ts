// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { readFileSync } from "node:fs";
import { expect, it } from "vitest";

const HOST_STYLES = readFileSync(
  new URL(
    "../../../packages/web/src/product/ProductPage.css.ts",
    import.meta.url,
  ),
  "utf8",
);

const DOCS_STYLES = readFileSync(
  new URL("./css/custom.css", import.meta.url),
  "utf8",
);

/** The text of a value with its whitespace folded, so a line break does not matter. */
function folded(value: string | undefined): string {
  return (value ?? "").replace(/\s+/g, "");
}

it("has the same container width as the product page", () => {
  const host = /const PAGE_WIDTH = "([^"]+)"/.exec(HOST_STYLES)?.[1];
  const docs = /--ifm-container-width:\s*([^;]+);/.exec(DOCS_STYLES)?.[1];
  expect(host).toBeDefined();
  expect(folded(docs)).toBe(folded(host));
});

it("has the same header height as the product page: one minimum target and a hairline of space above and below it", () => {
  const host = /const HEADER_HEIGHT = `([^`]+)`/.exec(HOST_STYLES)?.[1] ?? "";
  const docs = /--ifm-navbar-height:\s*([^;]+);/.exec(DOCS_STYLES)?.[1];
  const asDocs = host
    .replace(/\$\{tokens\.size\.minTarget\}/g, "var(--mc-size-min-target)")
    .replace(/\$\{tokens\.space\.xxs\}/g, "var(--mc-space-xxs)");
  expect(folded(docs)).toBe(folded(asDocs));
});

it("has the same side padding of the column as the product page", () => {
  expect(HOST_STYLES).toMatch(
    /paddingInlineStart: `max\(\$\{tokens\.space\.md\}, env\(safe-area-inset-left/,
  );
  expect(HOST_STYLES).toMatch(
    /paddingInlineStart: `max\(\$\{tokens\.space\.xl\}, env\(safe-area-inset-left/,
  );
  expect(DOCS_STYLES).toContain("--column-inline: max(var(--mc-space-md)");
  expect(DOCS_STYLES).toContain("--column-inline: max(var(--mc-space-xl)");
});
