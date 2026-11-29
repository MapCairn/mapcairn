// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import {
  createFakeServices,
  createLanguageCatalogue,
  createMessageCatalogue,
  EN_GB_CATALOGUE,
  FakeMessageCatalogue,
  type MessageCatalogue,
} from "@mapcairn/core";
import { act, render, waitFor } from "@testing-library/react";
import { createRoutesStub } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AF_CATALOGUE } from "../i18n/af";
import { PRIVACY_TITLE } from "../i18n/pageTitle";
import { HostDocument } from "./HostDocument";
import { HostProvider } from "./HostProvider";

const AFRIKAANS = createMessageCatalogue("af", AF_CATALOGUE, EN_GB_CATALOGUE);

function offering(load: (tag: string) => Promise<MessageCatalogue>) {
  return createFakeServices({
    messages: new FakeMessageCatalogue({ language: "en-GB" }),
    languages: createLanguageCatalogue(
      [
        { tag: "en-GB", label: "English" },
        { tag: "ar", label: "Arabic" },
        { tag: "af", label: "Afrikaans" },
      ],
      "en-GB",
      load,
    ),
  });
}

function renderDocument(services: ReturnType<typeof createFakeServices>) {
  const Stub = createRoutesStub([
    {
      path: "/",
      handle: PRIVACY_TITLE,
      Component: () => (
        <HostProvider services={services}>
          <HostDocument />
        </HostProvider>
      ),
    },
  ]);
  return render(<Stub initialEntries={["/"]} />);
}

describe("HostDocument", () => {
  beforeEach(() => {
    document.title = "Server title";
  });

  afterEach(() => {
    document.title = "";
    document.documentElement.removeAttribute("lang");
    document.documentElement.removeAttribute("dir");
  });

  it("sets lang on the document to the language in use, and the title in it", () => {
    renderDocument(createFakeServices({ messages: AFRIKAANS }));
    expect(document.documentElement.lang).toBe("af");
    expect(document.title).toBe("Privaatheidsbeleid | MapCairn");
  });

  it("follows the language when the person's choice loads", async () => {
    const services = offering((tag) =>
      Promise.resolve(
        tag === "af" ? AFRIKAANS : new FakeMessageCatalogue({ language: tag }),
      ),
    );
    services.fakes.settings.set({ language: "af" });
    renderDocument(services);
    await waitFor(() => expect(document.documentElement.lang).toBe("af"));
    expect(document.title).toBe("Privaatheidsbeleid | MapCairn");
  });

  it("follows the person changing the choice while it is shown", async () => {
    const services = offering((tag) =>
      Promise.resolve(new FakeMessageCatalogue({ language: tag })),
    );
    renderDocument(services);
    expect(document.documentElement.lang).toBe("en-GB");
    await act(async () => services.fakes.settings.set({ language: "ar" }));
    await waitFor(() => expect(document.documentElement.lang).toBe("ar"));
    expect(document.documentElement.dir).toBe("rtl");
  });

  it("keeps the pre-paint language while its catalogue is loading, then settles on it", async () => {
    let finish!: (messages: FakeMessageCatalogue) => void;
    const loading = new Promise<FakeMessageCatalogue>((resolve) => {
      finish = resolve;
    });
    const services = offering(() => loading);
    services.fakes.settings.set({ language: "ar" });
    document.documentElement.lang = "ar";
    document.documentElement.dir = "rtl";
    renderDocument(services);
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
    const services = offering(() => loading);
    services.fakes.settings.set({ language: "ar" });
    document.documentElement.lang = "ar";
    document.documentElement.dir = "rtl";
    renderDocument(services);
    expect(document.documentElement.lang).toBe("ar");
    await act(async () => fail(new Error("load failed")));
    expect(document.documentElement.lang).toBe("en-GB");
    expect(document.documentElement.dir).toBe("ltr");
    warn.mockRestore();
  });

  it("reads the browser's languages when the person has chosen none", async () => {
    const services = offering((tag) =>
      Promise.resolve(new FakeMessageCatalogue({ language: tag })),
    );
    services.fakes.preferences.set({ languages: ["af-ZA"] });
    renderDocument(services);
    await waitFor(() => expect(document.documentElement.lang).toBe("af"));
  });
});
