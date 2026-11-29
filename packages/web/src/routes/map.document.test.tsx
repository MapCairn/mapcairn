// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import {
  createFakeServices,
  createMessageCatalogue,
  EN_GB_CATALOGUE,
} from "@mapcairn/core";
import { render, screen } from "@testing-library/react";
import { createRoutesStub } from "react-router";
import { afterEach, describe, expect, it, vi } from "vitest";
import { HostProvider } from "../host/HostProvider";
import { AF_CATALOGUE } from "../i18n/af";
import MapRoute, { handle } from "./map";

// The map element is covered where it is drawn; here the page around it is.
vi.mock("../app/HostMap", () => ({
  HostMap: () => <p data-testid="host-map">the map</p>,
}));

describe("the playground page", () => {
  afterEach(() => {
    document.title = "";
    document.documentElement.removeAttribute("lang");
    document.documentElement.removeAttribute("dir");
  });

  it("keeps the document's language and title in the host's language and draws the map element once it has hydrated", () => {
    const Stub = createRoutesStub([
      {
        path: "/map",
        handle,
        Component: () => (
          <HostProvider
            services={createFakeServices({
              messages: createMessageCatalogue(
                "af",
                AF_CATALOGUE,
                EN_GB_CATALOGUE,
              ),
            })}
          >
            <MapRoute />
          </HostProvider>
        ),
      },
    ]);
    render(<Stub initialEntries={["/map"]} />);

    expect(document.documentElement.lang).toBe("af");
    expect(document.title).toBe(`MapCairn | ${AF_CATALOGUE["host.title.map"]}`);
    expect(screen.getByTestId("host-map")).toBeInTheDocument();
    expect(screen.queryByTestId("live-region-polite")).toBeNull();
  });
});
