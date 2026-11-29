// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { visuallyHidden } from "../VisuallyHidden/VisuallyHidden.css";
import { SkipLink } from "./SkipLink";

describe("SkipLink", () => {
  it("is a link to the target, named by its text", () => {
    render(
      <SkipLink targetId="main" data-testid="skip">
        Skip to content
      </SkipLink>,
    );
    const link = screen.getByRole("link", { name: "Skip to content" });
    expect(link.getAttribute("href")).toBe("#main");
    expect(screen.getByTestId("skip")).toBe(link);
  });

  it("comes first in the document and is reachable by keyboard", () => {
    render(
      <>
        <SkipLink targetId="main">Skip</SkipLink>
        <button type="button">Search</button>
      </>,
    );
    const focusable = document.body.querySelectorAll("a, button");
    expect(focusable[0]?.textContent).toBe("Skip");
    expect(focusable[0]?.getAttribute("tabindex")).toBeNull();
  });

  it("moves focus to the target and stops the hash jump", () => {
    render(
      <>
        <SkipLink targetId="main">Skip</SkipLink>
        <section id="main" tabIndex={-1} aria-label="Main" />
      </>,
    );
    const proceeded = fireEvent.click(screen.getByRole("link"));
    expect(document.activeElement).toBe(screen.getByRole("region"));
    expect(proceeded).toBe(false);
  });

  it("leaves the native jump alone when the target is missing", () => {
    render(<SkipLink targetId="missing">Skip</SkipLink>);
    expect(fireEvent.click(screen.getByRole("link"))).toBe(true);
  });

  it("calls a supplied onClick first and respects a prevented default", () => {
    const onClick = vi.fn((event: { preventDefault: () => void }) =>
      event.preventDefault(),
    );
    render(
      <>
        <SkipLink targetId="main" onClick={onClick}>
          Skip
        </SkipLink>
        <div id="main" tabIndex={-1} />
      </>,
    );
    fireEvent.click(screen.getByRole("link"));
    expect(onClick).toHaveBeenCalledTimes(1);
    expect(document.activeElement).toBe(document.body);
  });

  it("is hidden with the host's visually hidden class and merges a class name", () => {
    render(
      <SkipLink targetId="main" className="extra">
        Skip
      </SkipLink>,
    );
    const classes = screen.getByRole("link").className.split(" ");
    expect(classes).toContain(visuallyHidden);
    expect(classes).toContain("extra");
  });
});
