// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { readFileSync } from "node:fs";
import path from "node:path";
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { VisuallyHidden } from "./VisuallyHidden";
import { visuallyHidden } from "./VisuallyHidden.css";

/** The declarations of the `style({...})` call in a `.css.ts` file, without comments. */
function declarations(file: string): string {
  const source = readFileSync(file, "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
  return source.slice(source.indexOf("style({")).replace(/\s+/g, " ").trim();
}

describe("VisuallyHidden", () => {
  it("clips exactly as the SDK's does, so a scrolling page gains no overflow from it", () => {
    expect(declarations(path.join(__dirname, "VisuallyHidden.css.ts"))).toBe(
      declarations(
        path.join(
          __dirname,
          "../../../../map/src/ui/VisuallyHidden/VisuallyHidden.css.ts",
        ),
      ),
    );
  });

  it("keeps its text in the accessibility tree", () => {
    render(<VisuallyHidden>Skip ahead</VisuallyHidden>);
    expect(screen.getByText("Skip ahead")).toBeTruthy();
  });

  it("renders a span by default and any element on request", () => {
    const { rerender } = render(<VisuallyHidden>text</VisuallyHidden>);
    expect(screen.getByText("text").tagName).toBe("SPAN");
    rerender(<VisuallyHidden as="h1">MapCairn</VisuallyHidden>);
    expect(
      screen.getByRole("heading", { level: 1, name: "MapCairn" }),
    ).toBeTruthy();
  });

  it("hides with its own class and merges an extra one", () => {
    render(
      <VisuallyHidden className="extra" data-testid="hidden">
        text
      </VisuallyHidden>,
    );
    const classes = screen.getByTestId("hidden").className.split(" ");
    expect(classes).toContain(visuallyHidden);
    expect(classes).toContain("extra");
  });
});
