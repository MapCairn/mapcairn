// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { describe, expect, it } from "vitest";
import { markdownCopyPath } from "./markdownLinks";

describe("markdownCopyPath", () => {
  it("names the copy beside a page's folder: the permalink without its slash, then .md", () => {
    expect(markdownCopyPath("/guides/theming/")).toBe("/guides/theming.md");
    expect(markdownCopyPath("/api/core/BASEMAPS/")).toBe(
      "/api/core/BASEMAPS.md",
    );
  });

  it("gives the same answer with or without the trailing slash", () => {
    expect(markdownCopyPath("/guides/theming")).toBe("/guides/theming.md");
  });

  it("keeps the dots of a version in a page's address", () => {
    expect(markdownCopyPath("/changelog/0.1.0/")).toBe("/changelog/0.1.0.md");
  });

  it("names the front page's copy index.md", () => {
    expect(markdownCopyPath("/")).toBe("/index.md");
  });
});
