// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import {
  createFakeServices,
  createLanguageCatalogue,
  createMessageCatalogue,
  createMessageStore,
  EN_GB_CATALOGUE,
  FakeMessageCatalogue,
  type MessageCatalogue,
} from "@mapcairn/core";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MAP_TITLE } from "../i18n/pageTitle";
import { PSEUDO_CATALOGUE, PSEUDO_TAG } from "../testing/pseudoLocale";
import { followHostLanguage } from "./followHostLanguage";

const PSEUDO = createMessageCatalogue(
  PSEUDO_TAG,
  PSEUDO_CATALOGUE,
  EN_GB_CATALOGUE,
);
const ENGLISH = createMessageCatalogue(
  "en-GB",
  EN_GB_CATALOGUE,
  EN_GB_CATALOGUE,
);

function offering(load: (tag: string) => Promise<MessageCatalogue>) {
  return createFakeServices({
    messages: ENGLISH,
    languages: createLanguageCatalogue(
      [
        { tag: "en-GB", label: "English" },
        { tag: "ar", label: "Arabic" },
        { tag: PSEUDO_TAG, label: "English (expanded)" },
      ],
      "en-GB",
      load,
    ),
  });
}

/** Follows the language of `services` on this document, as a page does. */
function follow(
  services: ReturnType<typeof createFakeServices>,
  titled = true,
) {
  return followHostLanguage({
    document,
    store: createMessageStore(services),
    services,
    title: titled ? MAP_TITLE : undefined,
  });
}

beforeEach(() => {
  document.title = "Server title";
  document.body.innerHTML = `<a data-message="ui.skipToMap">Skip to map</a><p data-message="host.map.summary">summary</p>`;
});

afterEach(() => {
  document.title = "";
  document.body.innerHTML = "";
  document.documentElement.removeAttribute("lang");
  document.documentElement.removeAttribute("dir");
});

describe("followHostLanguage", () => {
  it("sets lang on the document to the language in use, and the title and marked words in it", () => {
    follow(createFakeServices({ messages: PSEUDO }));

    expect(document.documentElement.lang).toBe(PSEUDO_TAG);
    expect(document.title).toBe(
      `MapCairn | ${PSEUDO_CATALOGUE["host.title.map"]}`,
    );
    expect(document.querySelector("a")?.textContent).toBe(
      PSEUDO_CATALOGUE["ui.skipToMap"],
    );
    expect(document.querySelector("p")?.textContent).toBe(
      PSEUDO_CATALOGUE["host.map.summary"],
    );
  });

  it("leaves the tab title as the server wrote it for a page that names none, and still follows lang", () => {
    follow(createFakeServices({ messages: PSEUDO }), false);

    expect(document.title).toBe("Server title");
    expect(document.documentElement.lang).toBe(PSEUDO_TAG);
  });

  it("follows the language when the person's choice loads, and the words with it", async () => {
    const services = offering((tag) =>
      Promise.resolve(
        tag === PSEUDO_TAG
          ? PSEUDO
          : new FakeMessageCatalogue({ language: tag }),
      ),
    );
    services.fakes.settings.set({ language: PSEUDO_TAG });
    follow(services);

    await vi.waitFor(() =>
      expect(document.documentElement.lang).toBe(PSEUDO_TAG),
    );
    expect(document.title).toBe(
      `MapCairn | ${PSEUDO_CATALOGUE["host.title.map"]}`,
    );
    expect(document.querySelector("a")?.textContent).toBe(
      PSEUDO_CATALOGUE["ui.skipToMap"],
    );
  });

  it("follows the person changing the choice while the page is open, right to left where the language reads so", async () => {
    const services = offering((tag) =>
      Promise.resolve(new FakeMessageCatalogue({ language: tag })),
    );
    follow(services);
    expect(document.documentElement.lang).toBe("en-GB");

    services.fakes.settings.set({ language: "ar" });

    await vi.waitFor(() => expect(document.documentElement.lang).toBe("ar"));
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
    follow(services);
    expect(document.documentElement.lang).toBe("ar");
    expect(document.documentElement.dir).toBe("rtl");

    finish(new FakeMessageCatalogue({ language: "ar" }));
    await loading;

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
    follow(services);
    expect(document.documentElement.lang).toBe("ar");

    fail(new Error("load failed"));

    await vi.waitFor(() => expect(document.documentElement.lang).toBe("en-GB"));
    expect(document.documentElement.dir).toBe("ltr");
    warn.mockRestore();
  });

  it("reads the browser's languages when the person has chosen none", async () => {
    const services = offering((tag) =>
      Promise.resolve(new FakeMessageCatalogue({ language: tag })),
    );
    services.fakes.preferences.set({ languages: ["en-XA"] });
    follow(services);

    await vi.waitFor(() =>
      expect(document.documentElement.lang).toBe(PSEUDO_TAG),
    );
  });

  it("stops following when told to", async () => {
    const services = offering((tag) =>
      Promise.resolve(new FakeMessageCatalogue({ language: tag })),
    );
    const stop = follow(services);
    stop();

    services.fakes.settings.set({ language: "ar" });
    await Promise.resolve();

    expect(document.documentElement.lang).toBe("en-GB");
  });
});
