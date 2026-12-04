// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { renderHook } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { useFocusTargets } from "./useFocusTargets";

describe("useFocusTargets", () => {
  it("keeps one set of targets for as long as the chrome is drawn", () => {
    const { result, rerender } = renderHook(
      ({ focusMap }) => useFocusTargets(focusMap),
      { initialProps: { focusMap: vi.fn() } },
    );
    const first = result.current;

    rerender({ focusMap: vi.fn() });

    expect(result.current).toBe(first);
  });

  it("remembers a control and puts focus back on it", () => {
    const focusMap = vi.fn();
    const { result } = renderHook(() => useFocusTargets(focusMap));
    const opener = document.body.appendChild(document.createElement("button"));

    result.current.register("map-options", opener);
    result.current.restore("map-options");

    expect(document.activeElement).toBe(opener);
    expect(result.current.element("map-options")).toBe(opener);
    expect(focusMap).not.toHaveBeenCalled();
    opener.remove();
  });

  it("falls back to the map the latest time it was given", () => {
    const first = vi.fn();
    const second = vi.fn();
    const { result, rerender } = renderHook(
      ({ focusMap }) => useFocusTargets(focusMap),
      { initialProps: { focusMap: first } },
    );

    rerender({ focusMap: second });
    result.current.restore(null);

    expect(second).toHaveBeenCalledTimes(1);
    expect(first).not.toHaveBeenCalled();
  });
});
