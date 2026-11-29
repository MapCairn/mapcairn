// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { ArrowClockwise } from "@phosphor-icons/react";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { mirroredInRtl } from "../Icon/Icon.css";
import { Button } from "./Button";

describe("Button", () => {
  it("is a button named by its text, typed button so it never submits a form", () => {
    render(<Button data-testid="go">Reload</Button>);
    const button = screen.getByRole("button", { name: "Reload" });
    expect(button.getAttribute("type")).toBe("button");
    expect(screen.getByTestId("go")).toBe(button);
  });

  it("shows a hidden leading icon and keeps the text as the name", () => {
    render(<Button icon={ArrowClockwise}>Reload</Button>);
    const button = screen.getByRole("button", { name: "Reload" });
    expect(button.querySelector("svg")?.getAttribute("aria-hidden")).toBe(
      "true",
    );
  });

  it("draws no icon when none is given", () => {
    render(<Button>Reload</Button>);
    expect(screen.getByRole("button").querySelector("svg")).toBeNull();
  });

  it("passes mirrorInRtl on to its icon", () => {
    const { rerender } = render(<Button icon={ArrowClockwise}>Go</Button>);
    expect(document.querySelector("svg")?.getAttribute("class")).not.toContain(
      mirroredInRtl,
    );
    rerender(
      <Button icon={ArrowClockwise} mirrorInRtl>
        Go
      </Button>,
    );
    expect(document.querySelector("svg")?.getAttribute("class")).toContain(
      mirroredInRtl,
    );
  });

  it("calls onClick and merges a class name", () => {
    const onClick = vi.fn();
    render(
      <Button onClick={onClick} className="extra">
        Go
      </Button>,
    );
    const button = screen.getByRole("button");
    fireEvent.click(button);
    expect(onClick).toHaveBeenCalledTimes(1);
    expect(button.className).toContain("extra");
  });
});
