// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { type HeldFrames, holdFrames } from "../frameTestHarness";
import { Leaf } from "../lit/Leaf";
import { privateElements } from "../lit/privateElements";
import { statusMessagePart } from "../ui/StatusMessage/statusMessagePart";
import { identifyStatusProps } from "./identifyStatus";

let frames: HeldFrames;

beforeEach(async () => {
  await privateElements.define();
  frames = holdFrames();
});

afterEach(() => {
  frames.restore();
});

/** The line, given only what the mount gives it: no provider wraps it. */
function status(onCancel = vi.fn(), focusFallback = vi.fn()) {
  return (
    <Leaf
      part={statusMessagePart}
      props={identifyStatusProps({
        message: "Looking up what is here",
        dismissLabel: "Maak toe",
        focusFallback,
        onCancel,
      })}
    />
  );
}

/** Lets the two frames pass that fill the status element's live region. */
async function drawn() {
  await act(async () => {
    frames.step();
    frames.step();
    await Promise.resolve();
  });
}

describe("identifyStatusProps", () => {
  it("says the words it is given, as a status line", async () => {
    render(status());
    await drawn();

    expect(screen.getByTestId("identify-status")).toHaveTextContent(
      "Looking up what is here",
    );
  });

  it("ends the lookup from the line's dismiss button, named as it is told", async () => {
    const onCancel = vi.fn();
    render(status(onCancel));
    await drawn();

    fireEvent.click(screen.getByRole("button", { name: "Maak toe" }));

    expect(onCancel).toHaveBeenCalledOnce();
  });

  it("gives focus to the stop it is given when it goes away with focus inside it", async () => {
    const focusFallback = vi.fn();
    const view = render(status(vi.fn(), focusFallback));
    await drawn();
    screen.getByRole("button", { name: "Maak toe" }).focus();

    view.unmount();
    await act(async () => {
      await Promise.resolve();
    });

    expect(focusFallback).toHaveBeenCalledOnce();
  });
});
