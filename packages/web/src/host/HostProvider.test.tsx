// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import {
  createFakeServices,
  createLanguageCatalogue,
  FakeMessageCatalogue,
} from "@mapcairn/core";
import { act, render, screen } from "@testing-library/react";
import { renderToString } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { ENGLISH } from "../i18n/hostLanguages";
import {
  HostProvider,
  useHostLanguageLoad,
  useHostMessages,
  useHostServices,
} from "./HostProvider";

function Words() {
  const { t, language } = useHostMessages();
  return <p>{`${language}: ${t("app.reload", {})}`}</p>;
}

function afrikaans(
  load: (tag: string) => Promise<FakeMessageCatalogue>,
  messages = new FakeMessageCatalogue({ language: "en-GB" }),
) {
  return createFakeServices({
    messages,
    languages: createLanguageCatalogue(
      [
        { tag: "en-GB", label: "English" },
        { tag: "af", label: "Afrikaans" },
      ],
      "en-GB",
      load,
    ),
  });
}

describe("HostProvider", () => {
  it("hands the services to the pages below it, the same ones on every render", () => {
    const services = createFakeServices();
    const seen: unknown[] = [];
    function Probe() {
      seen.push(useHostServices());
      return null;
    }
    const { rerender } = render(
      <HostProvider services={services}>
        <Probe />
      </HostProvider>,
    );
    rerender(
      <HostProvider services={services}>
        <Probe />
      </HostProvider>,
    );
    expect(seen.length).toBeGreaterThan(1);
    expect(new Set(seen)).toEqual(new Set([services]));
  });

  it("refuses to give services outside it, because a missing provider is a wiring bug", () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    expect(() => render(<NeedsServices />)).toThrow(/HostProvider/);
    error.mockRestore();
  });

  it("speaks the services' catalogue when the host offers no languages", () => {
    render(
      <HostProvider services={createFakeServices()}>
        <Words />
      </HostProvider>,
    );
    expect(screen.getByText("en-GB: Reload")).toBeInTheDocument();
  });

  it("speaks English outside a provider, so a page can be rendered on its own", () => {
    render(<Words />);
    expect(screen.getByText(`${ENGLISH.language}: Reload`)).toBeInTheDocument();
  });

  it("follows the person's language once its catalogue has loaded", async () => {
    const services = afrikaans(() =>
      Promise.resolve(
        new FakeMessageCatalogue({
          language: "af",
          overrides: { "app.reload": "Herlaai" },
        }),
      ),
    );
    services.fakes.settings.set({ language: "af" });
    render(
      <HostProvider services={services}>
        <Words />
      </HostProvider>,
    );
    expect(await screen.findByText("af: Herlaai")).toBeInTheDocument();
  });

  it("keeps the first language while another loads, and renders it on the server", () => {
    const services = afrikaans(() => new Promise(() => {}));
    services.fakes.settings.set({ language: "af" });
    const html = renderToString(
      <HostProvider services={services}>
        <Words />
      </HostProvider>,
    );
    expect(html).toContain("en-GB: Reload");
  });

  it("says which language failed to load and loads it again on retry", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    let attempts = 0;
    const services = afrikaans(() => {
      attempts += 1;
      return attempts === 1
        ? Promise.reject(new Error("offline"))
        : Promise.resolve(new FakeMessageCatalogue({ language: "af" }));
    });
    services.fakes.settings.set({ language: "af" });
    let retry: () => void = () => {};
    function Load() {
      const load = useHostLanguageLoad();
      retry = load?.retry ?? retry;
      return <p>{load?.failed ?? "none failed"}</p>;
    }
    render(
      <HostProvider services={services}>
        <Words />
        <Load />
      </HostProvider>,
    );
    expect(await screen.findByText("af")).toBeInTheDocument();
    expect(screen.getByText("en-GB: Reload")).toBeInTheDocument();
    await act(async () => retry());
    expect(await screen.findByText("none failed")).toBeInTheDocument();
    expect(screen.getByText("af: Reload")).toBeInTheDocument();
    warn.mockRestore();
  });

  it("has no language load to report when the host offers no languages", () => {
    let load: unknown = "unset";
    function Load() {
      load = useHostLanguageLoad();
      return null;
    }
    render(
      <HostProvider services={createFakeServices()}>
        <Load />
      </HostProvider>,
    );
    expect(load).toBeUndefined();
  });
});

function NeedsServices() {
  useHostServices();
  return null;
}
