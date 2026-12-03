// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { act, renderHook } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { createChromeSession } from "./chromeSession";
import { useChromeState } from "./useChromeState";

describe("useChromeState", () => {
  it("reads the session's state, and says it has drawn each one", () => {
    const session = createChromeSession({ modal: false });
    const drawn = vi.spyOn(session, "drawn");

    const { result } = renderHook(() => useChromeState(session, false));

    expect(result.current).toBe(session.getState());
    expect(drawn).toHaveBeenLastCalledWith(result.current);
  });

  it("has a state published before it subscribed in the first result it commits", () => {
    const session = createChromeSession({ modal: false });
    session.publishPanelEdge(320);
    const seen: (number | null)[] = [];

    renderHook(() => {
      const state = useChromeState(session, false);
      seen.push(state.panelEdge);
    });

    expect(seen[0]).toBe(320);
  });

  it("draws again when the session settles a new state, and says it has drawn that one", () => {
    const session = createChromeSession({ modal: false });
    const drawn = vi.spyOn(session, "drawn");
    const { result } = renderHook(() => useChromeState(session, false));
    const before = result.current;

    act(() => session.publishPanelEdge(320));

    expect(result.current).not.toBe(before);
    expect(result.current.panelEdge).toBe(320);
    expect(drawn).toHaveBeenLastCalledWith(result.current);
  });

  it("tells the session when the sheet becomes modal, and not again for the same value", () => {
    const session = createChromeSession({ modal: false });
    const setModal = vi.spyOn(session, "setModal");
    const { rerender } = renderHook(
      ({ modal }) => useChromeState(session, modal),
      { initialProps: { modal: false } },
    );

    rerender({ modal: true });
    rerender({ modal: true });

    expect(setModal.mock.calls.map(([modal]) => modal)).toEqual([false, true]);
    expect(session.getState().tourHidden).toBe(true);
  });

  it("stops listening when it unmounts", () => {
    const session = createChromeSession({ modal: false });
    const unsubscribe = vi.fn();
    const subscribe = vi
      .spyOn(session, "subscribe")
      .mockReturnValue(unsubscribe);
    const { unmount } = renderHook(() => useChromeState(session, false));
    expect(subscribe).toHaveBeenCalledOnce();

    unmount();

    expect(unsubscribe).toHaveBeenCalledOnce();
  });
});
