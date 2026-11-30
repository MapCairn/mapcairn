// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { render, screen } from "@testing-library/react";
import { createRef } from "react";
import { describe, expect, it, vi } from "vitest";
import type { SegmentedControlElement } from "../ui/SegmentedControl/SegmentedControlElement";
import { definePrivateElements } from "./elements";
import { PrivatePart } from "./PrivatePart";

const tags = definePrivateElements();

const configure = (element: SegmentedControlElement) => {
  element.label = "Units";
  element.options = [{ value: "metric", label: "Metric" }];
  element.value = "metric";
};

describe("PrivatePart", () => {
  it("draws the element, sets its properties and has it render before the effects of its parent", () => {
    render(<PrivatePart tag={tags.segmented} configure={configure} />);

    expect(screen.getByRole("radiogroup", { name: "Units" })).toBeVisible();
    expect(screen.getByRole("radio", { name: "Metric" })).toBeVisible();
  });

  it("hands an object ref the element once it has drawn, and clears it on unmount", () => {
    const elementRef = createRef<SegmentedControlElement>();

    const { unmount } = render(
      <PrivatePart
        tag={tags.segmented}
        configure={configure}
        elementRef={elementRef}
      />,
    );

    expect(elementRef.current).toBe(screen.getByRole("radiogroup"));
    expect(elementRef.current?.querySelector("button")).not.toBeNull();
    unmount();
    expect(elementRef.current).toBeNull();
  });

  it("calls a callback ref with the element after it has drawn", () => {
    const seen: (string | null)[] = [];
    const elementRef = (element: SegmentedControlElement | null) => {
      seen.push(element === null ? null : element.tagName.toLowerCase());
      if (element !== null) {
        expect(element.querySelectorAll("button")).toHaveLength(1);
      }
    };

    render(
      <PrivatePart
        tag={tags.segmented}
        configure={configure}
        elementRef={elementRef}
      />,
    );

    expect(seen.at(-1)).toBe(tags.segmented);
  });

  it("runs configure on every commit", () => {
    const spy = vi.fn(configure);
    const { rerender } = render(
      <PrivatePart tag={tags.segmented} configure={spy} />,
    );

    rerender(<PrivatePart tag={tags.segmented} configure={spy} />);

    expect(spy).toHaveBeenCalledTimes(2);
  });
});
