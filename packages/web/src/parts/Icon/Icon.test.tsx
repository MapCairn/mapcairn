// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { MagnifyingGlass } from "@phosphor-icons/react";
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Icon } from "./Icon";
import { icon, mirroredInRtl } from "./Icon.css";

describe("Icon", () => {
  it("is hidden from assistive technology and not focusable", () => {
    render(<Icon icon={MagnifyingGlass} data-testid="icon" />);
    const svg = screen.getByTestId("icon");
    expect(svg.getAttribute("aria-hidden")).toBe("true");
    expect(svg.getAttribute("focusable")).toBe("false");
    expect(screen.queryByRole("img")).toBeNull();
  });

  it("takes its size from the system class and merges another", () => {
    render(
      <Icon icon={MagnifyingGlass} data-testid="icon" className="extra" />,
    );
    const classes = screen
      .getByTestId("icon")
      .getAttribute("class")
      ?.split(" ");
    expect(classes).toContain(icon);
    expect(classes).toContain("extra");
  });

  it("flips in a right-to-left page only when asked to", () => {
    const { rerender } = render(
      <Icon icon={MagnifyingGlass} data-testid="icon" />,
    );
    expect(screen.getByTestId("icon").getAttribute("class")).not.toContain(
      mirroredInRtl,
    );
    rerender(<Icon icon={MagnifyingGlass} data-testid="icon" mirrorInRtl />);
    expect(screen.getByTestId("icon").getAttribute("class")).toContain(
      mirroredInRtl,
    );
  });

  it("draws the regular weight, and the solid one when filled", () => {
    const { rerender } = render(
      <Icon icon={MagnifyingGlass} data-testid="icon" />,
    );
    const regular = screen.getByTestId("icon").innerHTML;
    rerender(<Icon icon={MagnifyingGlass} data-testid="icon" filled />);
    expect(screen.getByTestId("icon").innerHTML).not.toBe(regular);
  });
});
