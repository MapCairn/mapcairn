// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { createFakeServices } from "@mapcairn/core";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { type HeldFrames, holdFrames } from "../frameTestHarness";
import { privateElements } from "../lit/privateElements";
import { ServicesProvider } from "../services";
import { LiveRegionProvider } from "../ui/LiveRegion";
import { IdentifyStatus } from "./IdentifyStatus";

let frames: HeldFrames;

beforeEach(async () => {
  await privateElements.define();
  frames = holdFrames();
});

afterEach(() => {
  frames.restore();
});

function renderStatus(message: string, onCancel = vi.fn()) {
  render(
    <ServicesProvider services={createFakeServices()}>
      <LiveRegionProvider>
        <IdentifyStatus message={message} onCancel={onCancel} />
      </LiveRegionProvider>
    </ServicesProvider>,
  );
  return onCancel;
}

/** Lets the two frames pass that fill the status element's live region. */
async function drawn() {
  await act(async () => {
    frames.step();
    frames.step();
    await Promise.resolve();
  });
}

describe("IdentifyStatus", () => {
  it("says the words it is given, as a status line", async () => {
    renderStatus("Looking up what is here");
    await drawn();

    expect(screen.getByTestId("identify-status")).toHaveTextContent(
      "Looking up what is here",
    );
  });

  it("ends the lookup from the line's dismiss button", async () => {
    const onCancel = renderStatus("Looking up what is here");
    await drawn();

    fireEvent.click(screen.getByRole("button", { name: "Dismiss" }));

    expect(onCancel).toHaveBeenCalledOnce();
  });
});
