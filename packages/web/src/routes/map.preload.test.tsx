// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { createFakeServices } from "@mapcairn/core";
import { renderToString } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { HostProvider } from "../host/HostProvider";
import MapRoute from "./map";

// It writes no markup and reads the router's matches, which a plain string
// render has none of.
vi.mock("../host/HostDocument", () => ({ HostDocument: () => null }));

// What a production server build is told the client's chunk is called.
vi.mock("virtual:mapcairn/elements-chunk", () => ({
  default: "/assets/js/elements-abc123.js",
}));

describe("map route server render, where the elements chunk is known", () => {
  it("asks the browser to fetch it beside the page's own scripts", () => {
    const html = renderToString(
      <HostProvider services={createFakeServices()}>
        <MapRoute />
      </HostProvider>,
    );

    expect(html).toMatch(
      /<link rel="modulepreload"[^>]* href="\/assets\/js\/elements-abc123\.js"/,
    );
  });
});
