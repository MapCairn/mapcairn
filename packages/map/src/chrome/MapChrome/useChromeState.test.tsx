// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { act, renderHook } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { createChromeSession } from "./chromeSession";
import { useChromeState } from "./useChromeState";

describe("useChromeState", () => {
  it("reads the session's state, and tells it nothing", () => {
    const session = createChromeSession();
    const drawn = vi.spyOn(session, "drawn");
    const setModal = vi.spyOn(session, "setModal");

    const { result } = renderHook(() => useChromeState(session));

    expect(result.current).toBe(session.getState());
    expect(drawn).not.toHaveBeenCalled();
    expect(setModal).not.toHaveBeenCalled();
  });

  it("has a state published before it subscribed in the first result it commits", () => {
    const session = createChromeSession();
    session.publishPanelEdge(320);
    const seen: (number | null)[] = [];

    renderHook(() => {
      const state = useChromeState(session);
      seen.push(state.panelEdge);
    });

    expect(seen[0]).toBe(320);
  });

  it("draws again when the session settles a new state", () => {
    const session = createChromeSession();
    const { result } = renderHook(() => useChromeState(session));
    const before = result.current;

    act(() => session.publishPanelEdge(320));

    expect(result.current).not.toBe(before);
    expect(result.current.panelEdge).toBe(320);
  });

  it("stops listening when it unmounts", () => {
    const session = createChromeSession();
    const unsubscribe = vi.fn();
    const subscribe = vi
      .spyOn(session, "subscribe")
      .mockReturnValue(unsubscribe);
    const { unmount } = renderHook(() => useChromeState(session));
    expect(subscribe).toHaveBeenCalledOnce();

    unmount();

    expect(unsubscribe).toHaveBeenCalledOnce();
  });
});
