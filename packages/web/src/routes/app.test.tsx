// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { createFakeServices } from "@mapcairn/core";
import { render, screen } from "@testing-library/react";
import { createElement } from "react";
import { createRoutesStub } from "react-router";
import { describe, expect, it, vi } from "vitest";
import { useHostServices } from "../host/HostProvider";

const fakeServices = createFakeServices();
const createServices = vi.fn(() => fakeServices);
vi.mock("../composition/createServices", () => ({
  createServices: () => createServices(),
}));

const { default: AppLayout } = await import("./app");

describe("the app layout", () => {
  it("builds the services once and hands them to the pages inside it, and no more", () => {
    createServices.mockClear();
    const Probe = () =>
      createElement(
        "p",
        null,
        useHostServices() === fakeServices
          ? "services ready"
          : "wrong services",
      );
    const Stub = createRoutesStub([
      {
        path: "/",
        Component: AppLayout,
        children: [{ path: "privacy", Component: Probe }],
      },
    ]);

    const { rerender } = render(
      createElement(Stub, { initialEntries: ["/privacy"] }),
    );
    rerender(createElement(Stub, { initialEntries: ["/privacy"] }));

    expect(screen.getByText("services ready")).toBeInTheDocument();
    expect(createServices).toHaveBeenCalledTimes(1);
    expect(screen.queryByTestId("live-region-polite")).toBeNull();
  });
});
