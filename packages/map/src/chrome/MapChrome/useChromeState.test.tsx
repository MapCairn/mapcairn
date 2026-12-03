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

  it("draws again when the session settles a new state", () => {
    const session = createChromeSession({ modal: false });
    const { result } = renderHook(() => useChromeState(session, false));
    const before = result.current;

    act(() => session.publishPanelEdge(320));

    expect(result.current).not.toBe(before);
    expect(result.current.panelEdge).toBe(320);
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
    const { unmount } = renderHook(() => useChromeState(session, false));
    const unsubscribe = vi.fn();
    const subscribe = vi
      .spyOn(session, "subscribe")
      .mockReturnValue(unsubscribe);
    const second = renderHook(() => useChromeState(session, false));
    expect(subscribe).toHaveBeenCalledOnce();

    second.unmount();
    unmount();

    expect(unsubscribe).toHaveBeenCalledOnce();
  });
});
