// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import {
  type DefinitionText,
  FakeMessageCatalogue,
  type TourState,
  type TourStep,
} from "@mapcairn/core";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  createTourCardBehaviour,
  leaveTourCard,
  type TourCardAfterPaint,
} from "./tourCardBehaviour";

const ANNOUNCEMENT: DefinitionText = "Welcome to the map";

const STEP = { target: "measure" } as unknown as TourStep;

function afterPaint(
  overrides: Partial<TourCardAfterPaint> = {},
): TourCardAfterPaint {
  return {
    state: { status: "welcome", step: 0 } as TourState,
    step: null,
    focusRequest: 0,
    hidden: false,
    heading: null,
    messages: new FakeMessageCatalogue(),
    announce: vi.fn(),
    welcomeAnnouncement: ANNOUNCEMENT,
    reducedMotion: false,
    elementFor: () => null,
    ...overrides,
  };
}

/** A control the tour can ring, which the focus targets find by name. */
function control(): HTMLButtonElement {
  const button = document.createElement("button");
  button.scrollIntoView = vi.fn();
  document.body.append(button);
  return button;
}

afterEach(() => {
  document.body.replaceChildren();
});

describe("the welcome announcement", () => {
  it("is spoken once while the welcome card shows, however many times the card is set", () => {
    const behaviour = createTourCardBehaviour();
    const announce = vi.fn();

    behaviour.afterPaint(afterPaint({ announce }));
    behaviour.afterPaint(afterPaint({ announce }));

    expect(announce).toHaveBeenCalledExactlyOnceWith("Welcome to the map");
  });

  it("is looked up in the catalogue when it is a key", () => {
    const announce = vi.fn();

    createTourCardBehaviour().afterPaint(
      afterPaint({
        announce,
        welcomeAnnouncement: "app.tour.welcome.announcement",
        messages: new FakeMessageCatalogue({
          overrides: { "app.tour.welcome.announcement": "Welkom by die kaart" },
        }),
      }),
    );

    expect(announce).toHaveBeenCalledExactlyOnceWith("Welkom by die kaart");
  });

  it("is not spoken for a step or the ending", () => {
    const behaviour = createTourCardBehaviour();
    const announce = vi.fn();

    behaviour.afterPaint(
      afterPaint({
        announce,
        state: { status: "running", step: 0 } as TourState,
      }),
    );

    expect(announce).not.toHaveBeenCalled();
  });

  it("is spoken again by a card of another visit, which has its own behaviour", () => {
    const announce = vi.fn();

    createTourCardBehaviour().afterPaint(afterPaint({ announce }));
    createTourCardBehaviour().afterPaint(afterPaint({ announce }));

    expect(announce).toHaveBeenCalledTimes(2);
  });
});

describe("the heading's focus", () => {
  it("takes focus once for a request, and not again for the same one", () => {
    const behaviour = createTourCardBehaviour();
    const heading = document.createElement("h2");
    heading.tabIndex = -1;
    document.body.append(heading);
    const focus = vi.spyOn(heading, "focus");

    behaviour.afterPaint(afterPaint({ heading, focusRequest: 1 }));
    behaviour.afterPaint(afterPaint({ heading, focusRequest: 1 }));
    behaviour.afterPaint(afterPaint({ heading, focusRequest: 2 }));

    expect(focus).toHaveBeenCalledTimes(2);
  });

  it("takes no focus while the card's slot is hidden, and takes it once the slot shows", () => {
    const behaviour = createTourCardBehaviour();
    const heading = document.createElement("h2");
    heading.tabIndex = -1;
    document.body.append(heading);

    behaviour.afterPaint(
      afterPaint({ heading, focusRequest: 1, hidden: true }),
    );
    expect(document.activeElement).not.toBe(heading);

    behaviour.afterPaint(
      afterPaint({ heading, focusRequest: 1, hidden: false }),
    );
    expect(document.activeElement).toBe(heading);
  });

  it("asks again while the heading cannot take focus, and stops once it has", () => {
    const behaviour = createTourCardBehaviour();
    const heading = document.createElement("h2");
    heading.tabIndex = -1;
    document.body.append(heading);
    // The first request finds the heading not yet able to take focus.
    const focus = vi
      .spyOn(heading, "focus")
      .mockImplementationOnce(() => undefined);

    behaviour.afterPaint(afterPaint({ heading, focusRequest: 1 }));
    expect(document.activeElement).not.toBe(heading);
    behaviour.afterPaint(afterPaint({ heading, focusRequest: 1 }));
    behaviour.afterPaint(afterPaint({ heading, focusRequest: 1 }));

    expect(document.activeElement).toBe(heading);
    expect(focus).toHaveBeenCalledTimes(2);
  });

  it("does nothing without a heading", () => {
    expect(() =>
      createTourCardBehaviour().afterPaint(afterPaint({ focusRequest: 1 })),
    ).not.toThrow();
  });
});

describe("the ring on a step's control", () => {
  it("marks the control, scrolls it into view and unmarks it when the step moves on", () => {
    const behaviour = createTourCardBehaviour();
    const measure = control();
    const elementFor = (name: string) => (name === "measure" ? measure : null);

    behaviour.afterPaint(afterPaint({ step: STEP, elementFor }));

    expect(measure.getAttribute("data-tour-highlight")).toBe("true");
    expect(measure.scrollIntoView).toHaveBeenCalledWith({
      block: "nearest",
      behavior: "smooth",
    });

    behaviour.afterPaint(afterPaint({ step: null, elementFor }));

    expect(measure.hasAttribute("data-tour-highlight")).toBe(false);
  });

  it("marks and scrolls once for a step, however many times the card is set", () => {
    const behaviour = createTourCardBehaviour();
    const measure = control();
    const elementFor = () => measure;

    behaviour.afterPaint(afterPaint({ step: STEP, elementFor }));
    behaviour.afterPaint(afterPaint({ step: STEP, elementFor }));

    expect(measure.scrollIntoView).toHaveBeenCalledOnce();
  });

  it("jumps rather than glides for a person who asked for less motion", () => {
    const behaviour = createTourCardBehaviour();
    const measure = control();

    behaviour.afterPaint(
      afterPaint({
        step: STEP,
        elementFor: () => measure,
        reducedMotion: true,
      }),
    );

    expect(measure.scrollIntoView).toHaveBeenCalledWith({
      block: "nearest",
      behavior: "auto",
    });
  });

  it("moves the ring when the motion preference changes, as the effect it replaces did", () => {
    const behaviour = createTourCardBehaviour();
    const measure = control();
    const elementFor = () => measure;

    behaviour.afterPaint(afterPaint({ step: STEP, elementFor }));
    behaviour.afterPaint(
      afterPaint({ step: STEP, elementFor, reducedMotion: true }),
    );

    expect(measure.scrollIntoView).toHaveBeenCalledTimes(2);
    expect(measure.getAttribute("data-tour-highlight")).toBe("true");
  });

  it("rings nothing for a control that is not on the page", () => {
    const behaviour = createTourCardBehaviour();

    expect(() =>
      behaviour.afterPaint(afterPaint({ step: STEP, elementFor: () => null })),
    ).not.toThrow();
  });

  it("does not ring a control that appears on a later commit with the same inputs, as the effect it replaces did not", () => {
    const behaviour = createTourCardBehaviour();
    const measure = control();
    let found: HTMLElement | null = null;
    const elementFor = () => found;

    behaviour.afterPaint(afterPaint({ step: STEP, elementFor }));
    found = measure;
    behaviour.afterPaint(afterPaint({ step: STEP, elementFor }));

    expect(measure.hasAttribute("data-tour-highlight")).toBe(false);
    expect(measure.scrollIntoView).not.toHaveBeenCalled();
  });

  it("looks again when the step changes after a miss", () => {
    const behaviour = createTourCardBehaviour();
    const measure = control();
    let found: HTMLElement | null = null;
    const elementFor = () => found;

    behaviour.afterPaint(afterPaint({ step: STEP, elementFor }));
    found = measure;
    behaviour.afterPaint(
      afterPaint({
        step: { target: "other" } as unknown as TourStep,
        elementFor,
      }),
    );

    expect(measure.getAttribute("data-tour-highlight")).toBe("true");
  });

  it("unmarks the control when the card is released", () => {
    const behaviour = createTourCardBehaviour();
    const measure = control();
    behaviour.afterPaint(afterPaint({ step: STEP, elementFor: () => measure }));

    behaviour.release();

    expect(measure.hasAttribute("data-tour-highlight")).toBe(false);
  });
});

describe("a slot that hides with focus inside the card", () => {
  function card(): HTMLElement {
    const element = document.createElement("div");
    const button = document.createElement("button");
    element.append(button);
    document.body.append(element);
    button.focus();
    return element;
  }

  it("gives focus up before it is painted hidden", () => {
    const restoreFocus = vi.fn();

    createTourCardBehaviour().beforePaint({
      hidden: true,
      card: card(),
      restoreFocus,
    });

    expect(restoreFocus).toHaveBeenCalledExactlyOnceWith(null);
  });

  it("keeps focus when the slot shows, or when focus is elsewhere", () => {
    const restoreFocus = vi.fn();
    const behaviour = createTourCardBehaviour();

    behaviour.beforePaint({ hidden: false, card: card(), restoreFocus });
    behaviour.beforePaint({
      hidden: true,
      card: document.createElement("div"),
      restoreFocus,
    });
    behaviour.beforePaint({ hidden: true, card: null, restoreFocus });

    expect(restoreFocus).not.toHaveBeenCalled();
  });
});

describe("leaveTourCard", () => {
  it("runs the action, and gives focus up when the card held it", () => {
    const element = document.createElement("div");
    const button = document.createElement("button");
    element.append(button);
    document.body.append(element);
    button.focus();
    const order: string[] = [];

    leaveTourCard(
      element,
      () => order.push("restore"),
      () => order.push("act"),
    );

    expect(order).toEqual(["act", "restore"]);
  });

  it("only runs the action when the card did not hold focus", () => {
    const restoreFocus = vi.fn();
    const action = vi.fn();

    leaveTourCard(document.createElement("div"), restoreFocus, action);

    expect(action).toHaveBeenCalledOnce();
    expect(restoreFocus).not.toHaveBeenCalled();
  });
});
