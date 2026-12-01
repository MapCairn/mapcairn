// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { DEFAULT_FAKE_VIEW } from "@mapcairn/core";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  ATTRIBUTION_FADE_MS,
  ATTRIBUTION_HOLD_MAX_MS,
  ATTRIBUTION_INTRO_MS,
  type CreditsInputs,
  createCreditsSession,
} from "./creditsSession";

const MOVED = { ...DEFAULT_FAKE_VIEW, zoom: 5 };

/** A way to report a user zoom, and who is listening for one. */
function userZooms() {
  const listeners = new Set<() => void>();
  return {
    listeners,
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    zoom: () => {
      for (const listener of [...listeners]) {
        listener();
      }
    },
  };
}

function setUp(first: Partial<CreditsInputs> = {}) {
  const zooms = userZooms();
  const changed = vi.fn();
  const returnFocus = vi.fn();
  const session = createCreditsSession({ changed, returnFocus });
  let inputs: CreditsInputs = {
    started: true,
    view: DEFAULT_FAKE_VIEW,
    introHeld: false,
    reducedMotion: false,
    onUserZoom: zooms.subscribe,
    ...first,
  };
  const update = (next: Partial<CreditsInputs> = {}) => {
    inputs = { ...inputs, ...next };
    session.update(inputs);
  };
  update();
  return { session, update, changed, returnFocus, zooms };
}

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

describe("the credits' first showing", () => {
  it("waits for the map to start", () => {
    const { session, update } = setUp({ started: false });
    expect(session.state).toMatchObject({ open: false, introStarted: false });

    update({ started: true });

    expect(session.state).toMatchObject({
      open: true,
      intro: true,
      introStarted: true,
      requests: 0,
    });
  });

  it("collapses after five seconds, fading first", () => {
    const { session, changed } = setUp();
    vi.advanceTimersByTime(ATTRIBUTION_INTRO_MS - 1);
    expect(session.state).toMatchObject({ open: true, fading: false });

    changed.mockClear();
    vi.advanceTimersByTime(1);
    expect(session.state).toMatchObject({ open: true, fading: true });
    expect(changed).toHaveBeenCalled();

    changed.mockClear();
    vi.advanceTimersByTime(ATTRIBUTION_FADE_MS - 1);
    expect(session.state.open).toBe(true);
    vi.advanceTimersByTime(1);
    expect(session.state).toMatchObject({ open: false, fading: false });
    expect(changed).toHaveBeenCalled();
  });

  it("collapses at once under reduced motion", () => {
    const { session } = setUp({ reducedMotion: true });

    vi.advanceTimersByTime(ATTRIBUTION_INTRO_MS);

    expect(session.state).toMatchObject({ open: false, fading: false });
  });

  it("collapses on the first zoom the person makes, and stops listening", () => {
    const { session, zooms } = setUp();

    zooms.zoom();

    expect(session.state.fading).toBe(true);
    expect(zooms.listeners.size).toBe(0);
  });

  it("listens to a new source of zooms in place of the old one", () => {
    const { update, zooms, session } = setUp();
    const next = userZooms();

    update({ onUserZoom: next.subscribe });

    expect(zooms.listeners.size).toBe(0);
    next.zoom();
    expect(session.state.fading).toBe(true);
  });

  it("collapses when the map moves", () => {
    const { session, update } = setUp();

    update({ view: MOVED });

    expect(session.state.fading).toBe(true);
  });

  it("stays open for the same view reported again", () => {
    const { session, update } = setUp();

    update({
      view: {
        ...DEFAULT_FAKE_VIEW,
        center: { ...DEFAULT_FAKE_VIEW.center },
      },
    });

    expect(session.state).toMatchObject({ open: true, fading: false });
  });

  it("stays open once focus moves into it", () => {
    const { session } = setUp();

    session.focusEntered();
    vi.advanceTimersByTime(ATTRIBUTION_INTRO_MS + ATTRIBUTION_FADE_MS);

    expect(session.state).toMatchObject({ open: true, intro: false });
  });

  it("closes at once, with no fade, on a press of the button", () => {
    const { session, zooms } = setUp();

    session.toggle();

    expect(session.state).toMatchObject({
      open: false,
      intro: false,
      fading: false,
    });
    expect(vi.getTimerCount()).toBe(0);
    expect(zooms.listeners.size).toBe(0);
  });

  it("is left open for the rest of its time by a hold set after it began", () => {
    const { session, update } = setUp();
    vi.advanceTimersByTime(ATTRIBUTION_INTRO_MS / 5);

    update({ introHeld: true });

    expect(session.state).toMatchObject({ open: true, fading: false });
    vi.advanceTimersByTime((ATTRIBUTION_INTRO_MS * 4) / 5 - 1);
    expect(session.state).toMatchObject({ open: true, fading: false });
    vi.advanceTimersByTime(1);
    expect(session.state.fading).toBe(true);
  });

  it("gives way to an untimed popover after two presses, with the map started", () => {
    const { session, zooms } = setUp();

    session.toggle();
    session.toggle();
    vi.advanceTimersByTime(ATTRIBUTION_INTRO_MS * 3);

    expect(session.state).toMatchObject({
      open: true,
      intro: false,
      fading: false,
      requests: 1,
      showings: 2,
    });
    expect(vi.getTimerCount()).toBe(0);
    expect(zooms.listeners.size).toBe(0);
  });

  it("is shown only once", () => {
    const { session, update } = setUp();
    vi.advanceTimersByTime(ATTRIBUTION_INTRO_MS + ATTRIBUTION_FADE_MS);

    update({ started: false });
    update({ started: true });

    expect(session.state.open).toBe(false);
  });
});

describe("a held first showing", () => {
  it("shows for the full time once the host lets go", () => {
    const { session, update } = setUp({ introHeld: true });
    vi.advanceTimersByTime(ATTRIBUTION_INTRO_MS * 3);
    expect(session.state).toMatchObject({ open: false, held: true });

    update({ introHeld: false });

    expect(session.state).toMatchObject({
      open: true,
      held: false,
      introStarted: true,
    });
    vi.advanceTimersByTime(ATTRIBUTION_INTRO_MS - 1);
    expect(session.state.fading).toBe(false);
    vi.advanceTimersByTime(1);
    expect(session.state.fading).toBe(true);
  });

  it("ends at the first zoom the person makes", () => {
    const { session, zooms } = setUp({ introHeld: true });

    zooms.zoom();

    expect(session.state).toMatchObject({ open: true, held: false });
  });

  it("ends when the map moves, and shows on the view it moved to", () => {
    const { session, update } = setUp({ introHeld: true });

    update({ view: MOVED });

    expect(session.state).toMatchObject({
      open: true,
      fading: false,
      held: false,
    });
  });

  it("does not end for the same view reported again", () => {
    const { session, update } = setUp({ introHeld: true });

    update({ view: { ...DEFAULT_FAKE_VIEW } });

    expect(session.state.open).toBe(false);
  });

  it("ends after the longest it may wait, and never starts again", () => {
    const { session, update } = setUp({ introHeld: true });
    vi.advanceTimersByTime(ATTRIBUTION_HOLD_MAX_MS - 1);
    expect(session.state.open).toBe(false);
    vi.advanceTimersByTime(1);
    expect(session.state).toMatchObject({ open: true, held: false });

    vi.advanceTimersByTime(ATTRIBUTION_INTRO_MS + ATTRIBUTION_FADE_MS);
    update({ introHeld: false });
    update({ introHeld: true });
    vi.advanceTimersByTime(ATTRIBUTION_HOLD_MAX_MS * 2);

    expect(session.state).toMatchObject({ open: false, held: false });
  });

  it("counts no time, and no view, before the map has started", () => {
    const { session, update } = setUp({ introHeld: true, started: false });
    vi.advanceTimersByTime(ATTRIBUTION_HOLD_MAX_MS * 2);

    update({ started: true, view: MOVED });

    expect(session.state.open).toBe(false);
    vi.advanceTimersByTime(ATTRIBUTION_HOLD_MAX_MS);
    expect(session.state.open).toBe(true);
  });

  it("counts as shown when the person opens it while it is held", () => {
    const { session, update } = setUp({ introHeld: true });

    session.toggle();
    session.toggle();
    update({ introHeld: false });

    expect(session.state.open).toBe(false);
  });
});

describe("the credits the person opens", () => {
  function collapsed() {
    return setUp({ started: false });
  }

  it("opens and counts a request and a showing, and closes without either", () => {
    const { session, changed } = collapsed();

    session.toggle();

    expect(session.state).toMatchObject({
      open: true,
      intro: false,
      requests: 1,
      showings: 1,
    });
    expect(changed).toHaveBeenCalled();

    changed.mockClear();
    session.toggle();

    expect(session.state).toMatchObject({
      open: false,
      requests: 1,
      showings: 1,
    });
    expect(changed).toHaveBeenCalled();
  });

  it("counts the first showing as a showing that no one asked for", () => {
    const { session } = setUp();

    expect(session.state).toMatchObject({ showings: 1, requests: 0 });
  });

  it("opens again, rather than closing, while it is fading out", () => {
    const { session } = setUp();
    vi.advanceTimersByTime(ATTRIBUTION_INTRO_MS);

    session.toggle();
    vi.advanceTimersByTime(ATTRIBUTION_FADE_MS * 2);

    expect(session.state).toMatchObject({ open: true, fading: false });
  });

  it("asks for focus to go back as it closes", () => {
    const { session, returnFocus } = collapsed();
    session.toggle();
    expect(returnFocus).not.toHaveBeenCalled();

    session.close();

    expect(returnFocus).toHaveBeenCalledOnce();
  });

  it("is dismissed at once, with no fade", () => {
    const { session } = collapsed();
    session.toggle();

    session.dismiss();

    expect(session.state).toMatchObject({ open: false, fading: false });
  });

  it("closes when the map moves from the view it opened on", () => {
    const { session, update } = collapsed();
    update({ view: MOVED });
    session.toggle();
    expect(session.state.open).toBe(true);

    update({ view: DEFAULT_FAKE_VIEW });

    expect(session.state.open).toBe(false);
  });

  it("has no timer of its own", () => {
    const { session, zooms } = collapsed();
    session.toggle();

    vi.advanceTimersByTime(ATTRIBUTION_HOLD_MAX_MS * 2);

    expect(session.state.open).toBe(true);
    expect(zooms.listeners.size).toBe(0);
  });
});

describe("disposing of the session", () => {
  it.each([
    ["a held showing", { introHeld: true }],
    ["the first showing", {}],
  ])("stops the timer and the zoom listener of %s", (_name, first) => {
    const { session, zooms, changed } = setUp(first);
    changed.mockClear();

    session.dispose();

    expect(zooms.listeners.size).toBe(0);
    expect(vi.getTimerCount()).toBe(0);
    expect(changed).not.toHaveBeenCalled();
  });

  it("stops the fade", () => {
    const { session } = setUp();
    vi.advanceTimersByTime(ATTRIBUTION_INTRO_MS);

    session.dispose();

    expect(vi.getTimerCount()).toBe(0);
  });

  it("starts its timers again when it is updated again", () => {
    const { session, update } = setUp();
    session.dispose();

    update();
    vi.advanceTimersByTime(ATTRIBUTION_INTRO_MS);

    expect(session.state.fading).toBe(true);
  });
});
