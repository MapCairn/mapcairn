// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { renderHook } from "@testing-library/react";
import { createRef, type RefObject } from "react";
import { describe, expect, it, vi } from "vitest";
import { useSectionHeadingRef } from "./useSectionHeadingRef";

interface Drawn {
  heading: HTMLHeadingElement | null;
}

const heading = () => document.createElement("h3");

function holder(drawn: Drawn | null): RefObject<Drawn | null> {
  return { current: drawn };
}

describe("useSectionHeadingRef", () => {
  it("fills an object ref with the heading the element drew", () => {
    const target = createRef<HTMLHeadingElement>();
    const drawn = heading();

    renderHook(() =>
      useSectionHeadingRef(target, holder({ heading: drawn }), "ready", 3),
    );

    expect(target.current).toBe(drawn);
  });

  it("calls a callback ref with null before the element exists", () => {
    const seen: (HTMLHeadingElement | null)[] = [];
    const callback = (value: HTMLHeadingElement | null) => {
      seen.push(value);
    };

    renderHook(() =>
      useSectionHeadingRef(callback, holder(null), "loading", 3),
    );

    expect(seen).toEqual([null]);
  });

  it("gives null when the element has no heading yet", () => {
    const target = createRef<HTMLHeadingElement>();

    renderHook(() =>
      useSectionHeadingRef(target, holder({ heading: null }), "ready", 3),
    );

    expect(target.current).toBeNull();
  });

  it("hands the heading over again when the level changes, and not otherwise", () => {
    const callback = vi.fn();
    const second = heading();
    const element: Drawn = { heading: heading() };
    const { rerender } = renderHook(
      ({ level, status }: { level: number; status: string }) =>
        useSectionHeadingRef(callback, holder(element), status, level),
      { initialProps: { level: 3, status: "ready" } },
    );
    expect(callback).toHaveBeenCalledTimes(1);

    rerender({ level: 3, status: "ready" });
    rerender({ level: 3, status: "ready" });
    expect(callback).toHaveBeenCalledTimes(1);

    element.heading = second;
    rerender({ level: 4, status: "ready" });
    // React clears the old ref (null) before it hands the new heading over.
    expect(callback.mock.calls.at(-1)?.[0]).toBe(second);
    expect(callback.mock.calls.at(-2)?.[0]).toBeNull();
  });

  it("hands the heading over again when the elements arrive", () => {
    const callback = vi.fn();
    const drawn = heading();
    const element: Drawn = { heading: null };
    const { rerender } = renderHook(
      ({ status }: { status: string }) =>
        useSectionHeadingRef(callback, holder(element), status, 3),
      { initialProps: { status: "loading" } },
    );
    expect(callback).toHaveBeenLastCalledWith(null);

    element.heading = drawn;
    rerender({ status: "ready" });

    expect(callback).toHaveBeenLastCalledWith(drawn);
  });

  it("clears the ref when the section goes", () => {
    const target = createRef<HTMLHeadingElement>();
    const { unmount } = renderHook(() =>
      useSectionHeadingRef(target, holder({ heading: heading() }), "ready", 3),
    );

    unmount();

    expect(target.current).toBeNull();
  });

  it("does nothing for a section with no ref", () => {
    expect(() =>
      renderHook(() =>
        useSectionHeadingRef(
          undefined,
          holder({ heading: heading() }),
          "ready",
          3,
        ),
      ),
    ).not.toThrow();
  });
});
