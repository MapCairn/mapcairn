// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { render } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { testMapContext } from "../chrome/MapChrome/chromeTestHarness";
import { MapContext } from "../host";
import { ToolOverlays } from "./ToolOverlays";

vi.mock("../lit/usePrivateElements", () => ({
  useLoadedPrivateElements: () => ({ status: "loading" }),
}));

describe("ToolOverlays while the private elements load", () => {
  it("draws nothing until they have arrived", () => {
    const { container } = render(
      <MapContext.Provider value={testMapContext()}>
        <ToolOverlays
          selected={null}
          drawn={null}
          accuracy={null}
          measure={null}
          directions={{ stops: [], showCrosshair: false }}
          pin={{ lat: 10, lng: 20 }}
          geometry={{
            layout: "sheet",
            viewport: { width: 0, height: 0 },
            panelEdge: null,
          }}
        />
      </MapContext.Provider>,
    );
    expect(container).toBeEmptyDOMElement();
  });
});
