// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { act, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { FocusRegistryProvider } from "../focusRegistry";
import { ChromeSurfaceContext } from "../MapChrome/chromeSurface";
import { renderChrome } from "../MapChrome/chromeTestHarness";
import { EndStack } from "./EndStack";
import { endStackMinHeightForZoom } from "./endStackHeight";
import { StatusShownContext } from "./statusShown";

const NEEDED = endStackMinHeightForZoom(false, false, true, 3);
const ZOOM = { name: "Zoom controls" } as const;

function stack(maxHeight: number, statusShown: boolean) {
  return (
    <ChromeSurfaceContext.Provider
      value={{
        publishSheetDetent: () => {},
        publishPanelEdge: () => {},
        endStackMaxHeight: maxHeight,
        tourHidden: false,
      }}
    >
      <StatusShownContext.Provider value={statusShown}>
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
      </StatusShownContext.Provider>
    </ChromeSurfaceContext.Provider>
  );
}

describe("the zoom group while a status message is up", () => {
  it("stays when a message takes the room it had", () => {
    const { rerenderChrome } = renderChrome(stack(NEEDED, false));
    expect(screen.getByRole("group", ZOOM)).toBeInTheDocument();

    rerenderChrome(stack(NEEDED - 100, true));

    expect(screen.getByRole("group", ZOOM)).toBeInTheDocument();
    expect(screen.getByTestId("end-stack")).toHaveAttribute(
      "data-zoom-yielded",
      "false",
    );
  });

  it("yields to the room the stack has once the message is gone", () => {
    const { rerenderChrome } = renderChrome(stack(NEEDED, false));
    rerenderChrome(stack(NEEDED - 100, true));

    rerenderChrome(stack(NEEDED - 100, false));

    expect(screen.queryByRole("group", ZOOM)).toBeNull();
    expect(screen.getByTestId("end-stack")).toHaveAttribute(
      "data-zoom-yielded",
      "true",
    );
  });

  it("stays away when it had yielded before the message, however much room the message leaves", () => {
    const { rerenderChrome } = renderChrome(stack(NEEDED - 1, false));
    expect(screen.queryByRole("group", ZOOM)).toBeNull();

    rerenderChrome(stack(NEEDED + 200, true));

    expect(screen.queryByRole("group", ZOOM)).toBeNull();
  });

  it("still follows the person's setting while a message is up", () => {
    const { services, rerenderChrome } = renderChrome(stack(NEEDED, false));
    rerenderChrome(stack(NEEDED - 100, true));

    act(() => {
      services.fakes.settings.set({ zoomButtons: false });
    });

    expect(screen.queryByRole("group", ZOOM)).toBeNull();
  });

  it("holds from the first render when a message is already up", () => {
    renderChrome(stack(NEEDED - 100, true));

    expect(screen.queryByRole("group", ZOOM)).toBeNull();
  });
});
