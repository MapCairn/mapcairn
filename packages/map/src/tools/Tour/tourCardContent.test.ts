// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import {
  FakeMessageCatalogue,
  type TourState,
  type TourStep,
} from "@mapcairn/core";
import { describe, expect, it } from "vitest";
import {
  createTourCardContent,
  type TourCardView,
  tourCardContent,
} from "./tourCardContent";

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

  it("looks the welcome words up when they are keys", () => {
    const messages = new FakeMessageCatalogue({
      overrides: {
        "app.tour.welcome.heading": "Nuut hier?",
        "app.tour.welcome.text": "'n Kort toer wys hoe.",
      },
    });
    expect(
      tourCardContent(messages, {
        state: { status: "welcome", step: 0 },
        step: null,
        welcome: {
          heading: "app.tour.welcome.heading",
          text: "app.tour.welcome.text",
        },
        ending: ENDING,
      }),
    ).toMatchObject({ heading: "Nuut hier?", text: "'n Kort toer wys hoe." });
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

describe("createTourCardContent", () => {
  // The controller hands over one state object until the tour moves.
  const WELCOMING: TourState = { status: "welcome", step: 0 };
  const view = (more: Partial<TourCardView> = {}): TourCardView => ({
    state: WELCOMING,
    step: null,
    welcome: WELCOME,
    ending: ENDING,
    ...more,
  });

  it("gives the same card while what it depends on is the same, so the element is not drawn again", () => {
    const contentOf = createTourCardContent();
    const messages = new FakeMessageCatalogue();

    const first = contentOf(messages, view());

    expect(contentOf(messages, view())).toBe(first);
  });

  it.each([
    ["the catalogue", () => ({ messages: new FakeMessageCatalogue() })],
    [
      "the tour's state",
      () => ({ view: view({ state: { status: "ended", step: 0 } }) }),
    ],
    ["the step", () => ({ view: view({ step: STEP }) })],
    ["the welcome words", () => ({ view: view({ welcome: { ...WELCOME } }) })],
    ["the ending words", () => ({ view: view({ ending: { ...ENDING } }) })],
  ] as const)("gives a new card when %s changes", (_name, change) => {
    const contentOf = createTourCardContent();
    const messages = new FakeMessageCatalogue();
    const first = contentOf(messages, view());
    const next = { messages, view: view(), ...change() };

    expect(contentOf(next.messages, next.view)).not.toBe(first);
  });
});
