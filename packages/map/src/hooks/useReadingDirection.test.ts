// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { act, renderHook } from "@testing-library/react";
import { createElement, StrictMode } from "react";
import { renderToString } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { useReadingDirection } from "./useReadingDirection";

afterEach(() => {
  vi.restoreAllMocks();
  document.documentElement.removeAttribute("dir");
});

describe("useReadingDirection", () => {
  it("is left to right when the page sets no direction", () => {
    const { result } = renderHook(() => useReadingDirection());

    expect(result.current).toBe("ltr");
  });

  it("is right to left when the page sets dir to rtl", () => {
    document.documentElement.setAttribute("dir", "rtl");
    const { result } = renderHook(() => useReadingDirection());

    expect(result.current).toBe("rtl");
  });

  it("follows a change of direction on the page", async () => {
    const { result } = renderHook(() => useReadingDirection());

    await act(async () => {
      document.documentElement.setAttribute("dir", "rtl");
      await Promise.resolve();
    });
    expect(result.current).toBe("rtl");

    await act(async () => {
      document.documentElement.setAttribute("dir", "ltr");
      await Promise.resolve();
    });
    expect(result.current).toBe("ltr");
  });

  it("is left to right for a server render, whatever the page says", () => {
    document.documentElement.setAttribute("dir", "rtl");
    function Probe() {
      return createElement("p", null, useReadingDirection());
    }

    expect(renderToString(createElement(Probe))).toBe("<p>ltr</p>");
  });

  it("stops watching the page once it is unmounted", () => {
    const observe = vi.spyOn(MutationObserver.prototype, "observe");
    const disconnect = vi.spyOn(MutationObserver.prototype, "disconnect");
    const { unmount } = renderHook(() => useReadingDirection());
    expect(observe).toHaveBeenCalledTimes(1);
    expect(disconnect).not.toHaveBeenCalled();

    unmount();

    expect(disconnect).toHaveBeenCalledTimes(1);
  });

  it("follows the page, and leaves none of its watchers behind, under StrictMode", async () => {
    const observe = vi.spyOn(MutationObserver.prototype, "observe");
    const disconnect = vi.spyOn(MutationObserver.prototype, "disconnect");
    const { result, unmount } = renderHook(() => useReadingDirection(), {
      wrapper: StrictMode,
    });

    await act(async () => {
      document.documentElement.setAttribute("dir", "rtl");
      await Promise.resolve();
    });
    expect(result.current).toBe("rtl");

    unmount();
    expect(disconnect).toHaveBeenCalledTimes(observe.mock.calls.length);
  });
});
