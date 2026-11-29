// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { createFakeServices } from "@mapcairn/core";
import { act, cleanup, render, screen } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router";
import { afterEach, describe, expect, it, vi } from "vitest";
import { HostProvider } from "../host/HostProvider";
import TwoMapsRoute, { UNLABELLED_QUERY } from "../routes/design.two-maps";
import { DESIGN_GUIDE_MARKER } from "./marker";
import { TwoMaps } from "./TwoMaps";

/** A stand-in for the element: the real one is covered where it is drawn. */
vi.mock("@mapcairn/map", async (importOriginal) => {
  const original = await importOriginal<object>();
  return {
    ...original,
    defineMapCairnElement: () => {
      if (customElements.get("mapcairn-map") !== undefined) {
        return;
      }
      customElements.define(
        "mapcairn-map",
        class extends HTMLElement {
          services: unknown;
          messageStore: unknown;
        },
      );
    },
  };
});

afterEach(cleanup);

function renderPage(page: React.ReactNode) {
  return render(
    <HostProvider services={createFakeServices()}>{page}</HostProvider>,
  );
}

/** The `label` of each map element on the page, in order. */
function labels(container: HTMLElement): (string | null)[] {
  return [...container.querySelectorAll("mapcairn-map")].map((element) =>
    element.getAttribute("label"),
  );
}

describe("TwoMaps", () => {
  it("holds the page's one main landmark and draws two maps, each with its label", () => {
    const { container } = renderPage(<TwoMaps />);

    expect(screen.getAllByRole("main")).toHaveLength(1);
    expect(labels(container)).toEqual(["First", "Second"]);
  });

  it("leaves the maps unlabelled when asked", () => {
    const { container } = renderPage(<TwoMaps unlabelled />);

    expect(labels(container)).toEqual([null, null]);
  });

  it("carries the marker that keeps it out of a production build", () => {
    const { container } = renderPage(<TwoMaps />);

    expect(
      container.querySelector(`[data-design-guide="${DESIGN_GUIDE_MARKER}"]`),
    ).not.toBeNull();
  });
});

describe("the two-maps route", () => {
  async function openRoute(search: string) {
    const router = createMemoryRouter(
      [{ path: "/design/two-maps", element: <TwoMapsRoute /> }],
      { initialEntries: [`/design/two-maps${search}`] },
    );
    const view = renderPage(<RouterProvider router={router} />);
    await act(async () => {
      await Promise.resolve();
    });
    return view.container;
  }

  it("labels the maps by default", async () => {
    expect(labels(await openRoute(""))).toEqual(["First", "Second"]);
  });

  it("leaves them unlabelled with the query", async () => {
    expect(labels(await openRoute(`?${UNLABELLED_QUERY}`))).toEqual([
      null,
      null,
    ]);
  });
});
