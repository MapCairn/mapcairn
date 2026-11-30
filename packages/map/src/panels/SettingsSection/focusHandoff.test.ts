// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { afterEach, describe, expect, it, vi } from "vitest";
import { FocusHandoff } from "./focusHandoff";

afterEach(() => {
  document.body.replaceChildren();
});

function handoff(active: () => Element | null = () => document.body) {
  const onGone = vi.fn();
  return { onGone, handoff: new FocusHandoff(onGone, active) };
}

describe("FocusHandoff", () => {
  it("hands focus on when the thing that had it goes and focus is left with nothing", () => {
    const { onGone, handoff: focus } = handoff();
    focus.update(true);
    focus.gainedFocus();

    focus.update(false);

    expect(onGone).toHaveBeenCalledOnce();
  });

  it("hands focus on when focus has no element at all", () => {
    const { onGone, handoff: focus } = handoff(() => null);
    focus.update(true);
    focus.gainedFocus();

    focus.update(false);

    expect(onGone).toHaveBeenCalledOnce();
  });

  it("does nothing while the thing is still shown, however often it is told", () => {
    const { onGone, handoff: focus } = handoff();
    focus.update(true);
    focus.gainedFocus();

    focus.update(true);
    focus.update(true);

    expect(onGone).not.toHaveBeenCalled();
  });

  it("does nothing when it goes without having had focus", () => {
    const { onGone, handoff: focus } = handoff();
    focus.update(true);

    focus.update(false);

    expect(onGone).not.toHaveBeenCalled();
  });

  it("does nothing when it was never shown", () => {
    const { onGone, handoff: focus } = handoff();
    focus.gainedFocus();

    focus.update(false);

    expect(onGone).not.toHaveBeenCalled();
  });

  it("leaves a person who moved on alone: a blur from a button still on the page ends the claim", () => {
    const { onGone, handoff: focus } = handoff();
    focus.update(true);
    focus.gainedFocus();
    focus.lostFocus(true);

    focus.update(false);

    expect(onGone).not.toHaveBeenCalled();
  });

  it("keeps the claim through the blur of a button that has gone, which is the focused button leaving", () => {
    const { onGone, handoff: focus } = handoff();
    focus.update(true);
    focus.gainedFocus();
    focus.lostFocus(false);

    focus.update(false);

    expect(onGone).toHaveBeenCalledOnce();
  });

  it("leaves focus alone when it is already on another element", () => {
    const elsewhere = document.createElement("button");
    document.body.append(elsewhere);
    const { onGone, handoff: focus } = handoff(() => elsewhere);
    focus.update(true);
    focus.gainedFocus();

    focus.update(false);

    expect(onGone).not.toHaveBeenCalled();
  });

  it("asks only once for each time it had focus", () => {
    const { onGone, handoff: focus } = handoff();
    focus.update(true);
    focus.gainedFocus();
    focus.update(false);

    focus.update(true);
    focus.update(false);

    expect(onGone).toHaveBeenCalledOnce();
  });

  it("forgets a claim that was not used because focus had gone elsewhere", () => {
    let active: Element | null = document.body;
    const { onGone, handoff: focus } = handoff(() => active);
    const elsewhere = document.createElement("button");
    document.body.append(elsewhere);
    focus.update(true);
    focus.gainedFocus();
    active = elsewhere;
    focus.update(false);

    active = document.body;
    focus.update(true);
    focus.update(false);

    expect(onGone).not.toHaveBeenCalled();
  });

  it("reads the page's own active element by default", () => {
    const onGone = vi.fn();
    const focus = new FocusHandoff(onGone);
    const button = document.createElement("button");
    document.body.append(button);
    focus.update(true);
    focus.gainedFocus();
    button.focus();
    button.remove();

    focus.update(false);

    expect(onGone).toHaveBeenCalledOnce();
  });
});
