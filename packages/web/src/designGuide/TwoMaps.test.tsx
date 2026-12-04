/** @jsxImportSource hono/jsx */
// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { cleanup, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { renderFragment } from "../server/render";
import { DESIGN_GUIDE_MARKER } from "./marker";
import { TwoMaps } from "./TwoMaps";

afterEach(() => {
  cleanup();
  document.body.innerHTML = "";
});

/** Puts the server's markup for the page in the document. */
async function renderPage(unlabelled?: boolean): Promise<void> {
  document.body.innerHTML = await renderFragment(
    <TwoMaps unlabelled={unlabelled} />,
  );
}

/** The `label` each box asks for, in order, `null` where it asks for none. */
function labels(): (string | null)[] {
  return [...document.querySelectorAll("[data-example-map]")].map((slot) =>
    slot.getAttribute("data-label"),
  );
}

describe("TwoMaps", () => {
  it("holds the page's one main landmark, a hidden heading and two boxes, each with its label", async () => {
    await renderPage();

    expect(screen.getAllByRole("main")).toHaveLength(1);
    expect(
      screen.getByRole("heading", { level: 1, name: "Two maps" }),
    ).toBeInTheDocument();
    expect(labels()).toEqual(["First", "Second"]);
  });

  it("leaves the boxes without a label when asked", async () => {
    await renderPage(true);

    expect(labels()).toEqual([null, null]);
  });

  it("carries the marker that keeps it out of a production build", async () => {
    await renderPage();

    expect(
      document.querySelector(`[data-design-guide="${DESIGN_GUIDE_MARKER}"]`),
    ).not.toBeNull();
  });
});
