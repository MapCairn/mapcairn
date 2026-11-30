// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { FakeMessageCatalogue, type TourStep } from "@mapcairn/core";
import { describe, expect, it } from "vitest";
import { tourCardContent } from "./tourCardContent";

const STEP: TourStep = {
  id: "search",
  heading: "app.tour.search.heading",
  text: "A plain text.",
  advance: { kind: "layer-on" },
};
const WELCOME = { heading: "New here?", text: "A short tour shows how." };
const ENDING = { heading: "Tour finished", text: "Help can start it again." };

function content(
  state: Parameters<typeof tourCardContent>[1]["state"],
  messages = new FakeMessageCatalogue(),
  step: TourStep | null = null,
) {
  return tourCardContent(messages, {
    state,
    step,
    welcome: WELCOME,
    ending: ENDING,
  });
}

describe("tourCardContent", () => {
  it("has no card while the tour is off", () => {
    expect(content({ status: "off", step: 0 })).toBeNull();
  });

  it("offers the welcome words with Take the tour and Skip, and no progress", () => {
    expect(content({ status: "welcome", step: 0 })).toEqual({
      heading: "New here?",
      text: "A short tour shows how.",
      progress: null,
      buttons: [
        { action: "take", variant: "primary", label: "Take the tour" },
        { action: "dismiss", variant: "secondary", label: "Skip" },
      ],
    });
  });

  it("shows a step with its progress, Next and Skip tour, looking keyed words up and leaving plain ones as written", () => {
    const messages = new FakeMessageCatalogue({
      overrides: { "app.tour.search.heading": "Vind 'n plek" },
    });
    expect(
      content({ status: "running", step: 0, steps: 3 }, messages, STEP),
    ).toEqual({
      heading: "Vind 'n plek",
      text: "A plain text.",
      progress: "Step 1 of 3",
      buttons: [
        { action: "next", variant: "primary", label: "Next" },
        { action: "dismiss", variant: "quiet", label: "Skip tour" },
      ],
    });
  });

  it("says Finish, and counts from one, on the last step", () => {
    const result = content(
      { status: "running", step: 2, steps: 3 },
      undefined,
      STEP,
    );
    expect(result?.progress).toBe("Step 3 of 3");
    expect(result?.buttons[0]).toEqual({
      action: "next",
      variant: "primary",
      label: "Finish",
    });
  });

  it("says Finish on the only step of a tour of one step", () => {
    const result = content(
      { status: "running", step: 0, steps: 1 },
      undefined,
      STEP,
    );
    expect(result?.buttons[0]?.label).toBe("Finish");
  });

  it("shows the ending with one Close button and no progress", () => {
    expect(content({ status: "ended", step: 0 })).toEqual({
      heading: "Tour finished",
      text: "Help can start it again.",
      progress: null,
      buttons: [{ action: "dismiss", variant: "primary", label: "Close" }],
    });
  });

  it("falls back to the ending's words when a running state has no step", () => {
    const result = content(
      { status: "running", step: 5, steps: 3 },
      undefined,
      null,
    );
    expect(result?.heading).toBe("Tour finished");
  });

  it("asks the catalogue by key for every word of a step", () => {
    const messages = new FakeMessageCatalogue();
    content({ status: "running", step: 0, steps: 3 }, messages, STEP);
    const keys = messages.calls.map((call) => call.key);
    expect(keys).toEqual(
      expect.arrayContaining([
        "tools.tour.progress",
        "tools.tour.next",
        "tools.tour.skipTour",
      ]),
    );
    expect(messages.calls).toContainEqual({
      key: "tools.tour.progress",
      params: { step: 1, total: 3 },
    });
  });
});
