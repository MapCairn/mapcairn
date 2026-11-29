// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { FocusRegistryProvider } from "../focusRegistry";
import { ChromeSurfaceContext } from "../MapChrome/chromeSurface";
import { renderChrome } from "../MapChrome/chromeTestHarness";
import { EndStack } from "./EndStack";
import { endStackMinHeightForZoom } from "./endStackHeight";

const NEEDED = endStackMinHeightForZoom(false, false, true, 3);
const ZOOM = { name: "Zoom controls" } as const;

/** The stack is as tall as `maxHeight` lets it, and the zoom group is judged by `zoomHeight`. */
function stack(maxHeight: number, zoomHeight: number | null) {
  return (
    <ChromeSurfaceContext.Provider
      value={{
        publishSheetDetent: () => {},
        publishPanelEdge: () => {},
        endStackMaxHeight: maxHeight,
        endStackZoomHeight: zoomHeight,
        tourHidden: false,
      }}
    >
      <FocusRegistryProvider focusMap={() => {}}>
        <EndStack
          bearing={0}
          onResetBearing={vi.fn()}
          onMapOptions={vi.fn()}
          onDraw={vi.fn()}
          onLocate={vi.fn()}
          onSettings={vi.fn()}
          canZoomIn
          canZoomOut
          onZoomIn={vi.fn()}
          onZoomOut={vi.fn()}
        />
      </FocusRegistryProvider>
    </ChromeSurfaceContext.Provider>
  );
}

describe("the height the zoom group is judged by", () => {
  it("is the height without status messages, so a message that shortens the stack keeps the group", () => {
    renderChrome(stack(NEEDED - 100, NEEDED));

    expect(screen.getByRole("group", ZOOM)).toBeInTheDocument();
    expect(screen.getByTestId("end-stack")).toHaveAttribute(
      "data-zoom-yielded",
      "false",
    );
  });

  it("yields when even that height is short", () => {
    renderChrome(stack(NEEDED - 100, NEEDED - 1));

    expect(screen.queryByRole("group", ZOOM)).toBeNull();
    expect(screen.getByTestId("end-stack")).toHaveAttribute(
      "data-zoom-yielded",
      "true",
    );
  });

  it("brings the group back when the room grows, and takes it away when it shrinks", () => {
    const { rerenderChrome } = renderChrome(stack(NEEDED - 100, NEEDED - 100));
    expect(screen.queryByRole("group", ZOOM)).toBeNull();

    rerenderChrome(stack(NEEDED + 50, NEEDED + 50));
    expect(screen.getByRole("group", ZOOM)).toBeInTheDocument();

    rerenderChrome(stack(NEEDED - 100, NEEDED - 100));
    expect(screen.queryByRole("group", ZOOM)).toBeNull();
  });

  it("keeps the same Zoom in button, and its focus, when a message comes and goes", () => {
    const { rerenderChrome } = renderChrome(stack(NEEDED + 50, NEEDED + 50));
    const zoomIn = screen.getByRole("button", { name: "Zoom in" });
    zoomIn.focus();

    rerenderChrome(stack(NEEDED - 100, NEEDED + 50));
    expect(screen.getByRole("button", { name: "Zoom in" })).toBe(zoomIn);
    expect(zoomIn).toHaveFocus();

    rerenderChrome(stack(NEEDED + 50, NEEDED + 50));
    expect(screen.getByRole("button", { name: "Zoom in" })).toBe(zoomIn);
    expect(zoomIn).toHaveFocus();
  });

  it("falls back to the stack's own height where none is given", () => {
    renderChrome(stack(NEEDED - 1, null));

    expect(screen.queryByRole("group", ZOOM)).toBeNull();
  });
});
