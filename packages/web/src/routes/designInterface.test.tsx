// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import {
  createFakeServices,
  createLanguageCatalogue,
  FakeMessageCatalogue,
} from "@mapcairn/core";
import { useServices } from "@mapcairn/map";
import { act, render, screen, waitFor } from "@testing-library/react";
import { createElement } from "react";
import { createRoutesStub } from "react-router";
import { afterEach, describe, expect, it, vi } from "vitest";
import { HostProvider } from "../host/HostProvider";
import ReactInterfaceLayout from "./reactInterface";

type Services = ReturnType<typeof createFakeServices>;

/** A route stub with the layout around one page, inside the host's provider as in the app. */
function stub(
  services: Services,
  page: () => null | ReturnType<typeof createElement>,
) {
  return createRoutesStub([
    {
      path: "/",
      Component: () => (
        <HostProvider services={services}>
          <ReactInterfaceLayout />
        </HostProvider>
      ),
      children: [{ path: "map", Component: page }],
    },
  ]);
}

function offering(
  tags: readonly { tag: string; direction?: "ltr" | "rtl" }[],
  load: (tag: string) => Promise<FakeMessageCatalogue>,
) {
  return createFakeServices({
    messages: new FakeMessageCatalogue({ language: "en-GB" }),
    languages: createLanguageCatalogue(
      [
        { tag: "en-GB", label: "English" },
        ...tags.map((t) => ({ ...t, label: t.tag })),
      ],
      "en-GB",
      load,
    ),
  });
}

describe("the layout around the pages that use the SDK's React interface", () => {
  afterEach(() => {
    document.documentElement.removeAttribute("lang");
    document.documentElement.removeAttribute("dir");
  });

  it("provides the host's services, the announcer and tooltips to the pages inside it", () => {
    const services = createFakeServices();
    const Probe = () =>
      createElement(
        "p",
        null,
        useServices() === services ? "services ready" : "wrong services",
      );
    const Stub = stub(services, Probe);
    render(createElement(Stub, { initialEntries: ["/map"] }));

    expect(screen.getByText("services ready")).toBeInTheDocument();
    expect(screen.getByTestId("live-region-polite")).toBeInTheDocument();
    expect(screen.getAllByTestId("live-region-polite")).toHaveLength(1);
    expect(screen.getAllByTestId("live-region-assertive")).toHaveLength(1);
  });

  it("sets lang on the document to the language in use", () => {
    const Stub = stub(
      createFakeServices({
        messages: new FakeMessageCatalogue({ language: "en-GB" }),
      }),
      () => null,
    );
    render(createElement(Stub, { initialEntries: ["/map"] }));
    expect(document.documentElement.lang).toBe("en-GB");
  });

  it("follows the language when the person's choice loads", async () => {
    const services = offering([{ tag: "af" }], (tag) =>
      Promise.resolve(new FakeMessageCatalogue({ language: tag })),
    );
    services.fakes.settings.set({ language: "af" });
    const Stub = stub(services, () => null);
    render(createElement(Stub, { initialEntries: ["/map"] }));
    await waitFor(() => expect(document.documentElement.lang).toBe("af"));
  });

  it("keeps direction in step with a loaded language and the host override", async () => {
    const services = offering([{ tag: "ar", direction: "ltr" }], (tag) =>
      Promise.resolve(new FakeMessageCatalogue({ language: tag })),
    );
    document.documentElement.dir = "rtl";
    services.fakes.settings.set({ language: "ar" });
    const Stub = stub(services, () => null);
    render(createElement(Stub, { initialEntries: ["/map"] }));
    await waitFor(() => expect(document.documentElement.lang).toBe("ar"));
    expect(document.documentElement.dir).toBe("ltr");
  });

  it("uses right-to-left direction when a right-to-left language loads", async () => {
    const services = offering([{ tag: "ar" }], (tag) =>
      Promise.resolve(new FakeMessageCatalogue({ language: tag })),
    );
    document.documentElement.dir = "ltr";
    services.fakes.settings.set({ language: "ar" });
    const Stub = stub(services, () => null);
    render(createElement(Stub, { initialEntries: ["/map"] }));
    await waitFor(() => expect(document.documentElement.lang).toBe("ar"));
    expect(document.documentElement.dir).toBe("rtl");
  });

  it("preserves the pre-paint language while its catalogue is loading", async () => {
    let finish!: (messages: FakeMessageCatalogue) => void;
    const loading = new Promise<FakeMessageCatalogue>((resolve) => {
      finish = resolve;
    });
    const services = offering([{ tag: "ar" }], () => loading);
    services.fakes.settings.set({ language: "ar" });
    document.documentElement.lang = "ar";
    document.documentElement.dir = "rtl";
    const Stub = stub(services, () => null);
    render(createElement(Stub, { initialEntries: ["/map"] }));

    expect(document.documentElement.lang).toBe("ar");
    expect(document.documentElement.dir).toBe("rtl");
    await act(async () => finish(new FakeMessageCatalogue({ language: "ar" })));
    expect(document.documentElement.lang).toBe("ar");
    expect(document.documentElement.dir).toBe("rtl");
  });

  it("restores the active language when the pre-paint language fails to load", async () => {
    let fail!: (error: Error) => void;
    const loading = new Promise<FakeMessageCatalogue>((_, reject) => {
      fail = reject;
    });
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const services = offering([{ tag: "ar" }], () => loading);
    services.fakes.settings.set({ language: "ar" });
    document.documentElement.lang = "ar";
    document.documentElement.dir = "rtl";
    const Stub = stub(services, () => null);
    render(createElement(Stub, { initialEntries: ["/map"] }));

    expect(document.documentElement.lang).toBe("ar");
    await act(async () => fail(new Error("load failed")));
    expect(document.documentElement.lang).toBe("en-GB");
    expect(document.documentElement.dir).toBe("ltr");
    warn.mockRestore();
  });
});
