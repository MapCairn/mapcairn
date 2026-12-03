// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import {
  createFakeServices,
  EN_GB_CATALOGUE,
  MapEngineError,
} from "@mapcairn/core";
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { ServicesProvider } from "../services";
import { LiveRegionProvider } from "../ui";
import { WebGlUnavailable } from "./WebGlUnavailable";

/** The message, drawn for a map whose failure is `error`. */
function renderFor(error: MapEngineError | null) {
  const services = createFakeServices();
  return render(
    <ServicesProvider services={services}>
      <LiveRegionProvider messages={services.messages}>
        <WebGlUnavailable map={{ error }} />
      </LiveRegionProvider>
    </ServicesProvider>,
  );
}

describe("WebGlUnavailable", () => {
  it("says so, with the advice, when the engine cannot start for want of WebGL, and announces it assertively", () => {
    renderFor(new MapEngineError("webgl-unavailable"));

    const found = screen.getByTestId("webgl-unavailable");
    expect(found.textContent).toContain(EN_GB_CATALOGUE["app.webgl.title"]);
    expect(found.textContent).toContain(EN_GB_CATALOGUE["app.webgl.advice"]);
    expect(screen.getByTestId("live-region-assertive").textContent).toContain(
      EN_GB_CATALOGUE["app.webgl.title"],
    );
  });

  it("draws and says nothing for a map that works or that failed for another reason", () => {
    for (const error of [null, new MapEngineError("load-failed")]) {
      const { unmount } = renderFor(error);
      expect(screen.queryByTestId("webgl-unavailable")).toBeNull();
      expect(screen.getByTestId("live-region-assertive").textContent).toBe("");
      unmount();
    }
  });
});
