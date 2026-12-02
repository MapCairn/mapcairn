// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { createFakeServices } from "@mapcairn/core";
import { fireEvent, render, screen } from "@testing-library/react";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { privateElements } from "../lit/privateElements";
import { ServicesProvider } from "../services";
import { LiveRegionProvider } from "../ui/LiveRegion";
import { IdentifyStatus } from "./IdentifyStatus";

beforeAll(async () => {
  await privateElements.define();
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

describe("IdentifyStatus", () => {
  it("says the words it is given, as a status line", async () => {
    renderStatus("Looking up what is here");

    expect(await screen.findByTestId("identify-status")).toHaveTextContent(
      "Looking up what is here",
    );
  });

  it("ends the lookup from the line's dismiss button", async () => {
    const onCancel = renderStatus("Looking up what is here");

    fireEvent.click(await screen.findByRole("button", { name: "Dismiss" }));

    expect(onCancel).toHaveBeenCalledOnce();
  });
});
