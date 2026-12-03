// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { render, screen } from "@testing-library/react";
import { createRef } from "react";
import { beforeAll, describe, expect, it } from "vitest";
import type { SegmentedControlElement } from "../ui/SegmentedControl/SegmentedControlElement";
import { Leaf } from "./Leaf";
import type { LeafPart } from "./leafPart";
import { privateElements } from "./privateElements";

beforeAll(async () => {
  await privateElements.define();
});

interface Units {
  readonly label: string;
}

const units: LeafPart<SegmentedControlElement, Units> = {
  element: "segmented",
  className: "units-box",
  configure(element, { label }) {
    element.label = label;
    element.options = [{ value: "metric", label: "Metric" }];
    element.value = "metric";
  },
};

describe("Leaf", () => {
  it("draws the part's element with its class, set from the props", () => {
    render(<Leaf part={units} props={{ label: "Units" }} />);

    const group = screen.getByRole("radiogroup", { name: "Units" });
    expect(group).toHaveClass("units-box");
    expect(group.querySelector("button")).not.toBeNull();
  });

  it("sets the element from the new props on the next commit", () => {
    const view = render(<Leaf part={units} props={{ label: "Units" }} />);

    view.rerender(<Leaf part={units} props={{ label: "Measures" }} />);

    expect(screen.getByRole("radiogroup", { name: "Measures" })).toBeVisible();
  });

  it("hands its ref the element once it has drawn", () => {
    const elementRef = createRef<SegmentedControlElement>();

    render(
      <Leaf part={units} props={{ label: "Units" }} elementRef={elementRef} />,
    );

    expect(elementRef.current).toBe(screen.getByRole("radiogroup"));
  });
});
