// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import {
  createMessageCatalogue,
  EN_GB_CATALOGUE,
  FakeMessageCatalogue,
  type MessageCatalogue,
} from "@mapcairn/core";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { createRoutesStub, Link, Outlet } from "react-router";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { AF_CATALOGUE } from "../i18n/af";
import { MAP_TITLE, PRIVACY_TITLE } from "../i18n/pageTitle";
import { DocumentTitle } from "./DocumentTitle";

const AFRIKAANS = createMessageCatalogue("af", AF_CATALOGUE, EN_GB_CATALOGUE);

/** Renders the title component on a route with `handle`, speaking `messages`. */
function renderOn(messages: MessageCatalogue, handle?: unknown) {
  const Stub = createRoutesStub([
    {
      path: "/",
      handle,
      Component: () => <DocumentTitle messages={messages} />,
    },
  ]);
  render(<Stub initialEntries={["/"]} />);
}

beforeEach(() => {
  document.title = "Server title";
});

afterEach(() => {
  document.title = "";
});

describe("DocumentTitle", () => {
  it("sets the English title of the page", () => {
    renderOn(new FakeMessageCatalogue(), PRIVACY_TITLE);

    expect(document.title).toBe("Privacy policy | MapCairn");
  });

  it("sets the title in Afrikaans when that is the language in use", () => {
    renderOn(AFRIKAANS, PRIVACY_TITLE);

    expect(document.title).toBe("Privaatheidsbeleid | MapCairn");
  });

  it("puts the product name first on the map page", () => {
    renderOn(AFRIKAANS, MAP_TITLE);

    expect(document.title).toBe("MapCairn | Interaktiewe kaart");
  });

  it("leaves the title alone on a page that names none", () => {
    renderOn(AFRIKAANS);

    expect(document.title).toBe("Server title");
  });

  it("goes back to the title it first found when navigation reaches a page that names none", async () => {
    const Stub = createRoutesStub([
      {
        path: "/",
        Component: () => (
          <>
            <DocumentTitle messages={AFRIKAANS} />
            <Link to="/privacy">privacy</Link>
            <Link to="/missing">missing</Link>
            <Outlet />
          </>
        ),
        children: [
          { path: "privacy", handle: PRIVACY_TITLE, Component: () => null },
          { path: "missing", Component: () => null },
        ],
      },
    ]);
    render(<Stub initialEntries={["/"]} />);
    expect(document.title).toBe("Server title");

    fireEvent.click(screen.getByRole("link", { name: "privacy" }));
    await waitFor(() =>
      expect(document.title).toBe("Privaatheidsbeleid | MapCairn"),
    );

    fireEvent.click(screen.getByRole("link", { name: "missing" }));
    await waitFor(() => expect(document.title).toBe("Server title"));
  });
});
