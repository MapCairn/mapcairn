// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { renderHook } from "@testing-library/react";
import type { ReactNode } from "react";
import { describe, expect, it } from "vitest";
import { createIdFactory } from "./idFactory";
import { IdFactoryContext, useScopedId } from "./useScopedId";

function within(ids: ReturnType<typeof createIdFactory>) {
  return ({ children }: { children: ReactNode }) => (
    <IdFactoryContext.Provider value={ids}>
      {children}
    </IdFactoryContext.Provider>
  );
}

describe("useScopedId", () => {
  it("takes the id from the map's factory, and keeps it across renders", () => {
    const ids = createIdFactory();
    const { result, rerender } = renderHook(() => useScopedId("sheet"), {
      wrapper: within(ids),
    });
    const first = result.current;

    rerender();

    expect(first.startsWith(ids.prefix)).toBe(true);
    expect(result.current).toBe(first);
  });

  it("gives the same component in two maps two ids", () => {
    const one = renderHook(() => useScopedId("sheet"), {
      wrapper: within(createIdFactory()),
    });
    const two = renderHook(() => useScopedId("sheet"), {
      wrapper: within(createIdFactory()),
    });

    expect(one.result.current).not.toBe(two.result.current);
  });

  it("still gives a different id to each use outside a mounted map", () => {
    const one = renderHook(() => useScopedId("sheet"));
    const two = renderHook(() => useScopedId("sheet"));

    expect(one.result.current).not.toBe(two.result.current);
  });
});
