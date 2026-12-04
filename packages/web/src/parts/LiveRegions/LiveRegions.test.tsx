/** @jsxImportSource hono/jsx */
// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { describe, expect, it } from "vitest";
import { screen } from "../../testing/domQueries";
import { visuallyHidden } from "../VisuallyHidden/VisuallyHidden.css";
import { LiveRegions } from "./LiveRegions";

describe("LiveRegions", () => {
  it("draws one polite status and one assertive alert, empty and hidden from sight", () => {
    document.body.innerHTML = (<LiveRegions />).toString() as string;
    const polite = screen.getByTestId("live-region-polite");
    const assertive = screen.getByTestId("live-region-assertive");
    expect(polite).toHaveAttribute("role", "status");
    expect(polite).toHaveAttribute("aria-live", "polite");
    expect(polite).toHaveAttribute("aria-atomic", "true");
    expect(assertive).toHaveAttribute("role", "alert");
    expect(assertive).toHaveAttribute("aria-live", "assertive");
    expect(assertive).toHaveAttribute("aria-atomic", "true");
    for (const region of [polite, assertive]) {
      expect(region).toBeEmptyDOMElement();
      expect(region.className.split(" ")).toContain(visuallyHidden);
    }
  });
});
