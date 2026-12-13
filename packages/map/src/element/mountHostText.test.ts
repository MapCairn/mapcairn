// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
/** The words and links a page gives a mounted map as plain data. */
import {
  createFakeMapAdapterFactory,
  EN_GB_CATALOGUE,
  type FakeMapAdapter,
  FakeRoutingProvider,
  MapEngineError,
} from "@mapcairn/core";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  button,
  container,
  destroyMounted,
  drawn,
  harness,
  mountOn,
} from "./elementTestHarness";
import { MapCairnError } from "./MapCairnError";
import type { MapCairnOptions } from "./types";

afterEach(destroyMounted);
function find(element: HTMLElement, selector: string): Promise<HTMLElement> {
  return vi.waitFor(() => {
    const found = element.querySelector<HTMLElement>(selector);
    expect(found, selector).not.toBeNull();
    return found as HTMLElement;
  });
}

/** Waits for the text of the element to be exactly `words`: a part fills its text after it is drawn. */
function textIs(
  element: HTMLElement,
  selector: string,
  words: string,
): Promise<void> {
  return vi.waitFor(() =>
    expect(element.querySelector(selector)?.textContent, selector).toBe(words),
  );
}

/** Waits for the text of the element to contain `words`. */
function textHas(
  element: HTMLElement,
  selector: string,
  words: string,
): Promise<void> {
  return vi.waitFor(() =>
    expect(element.querySelector(selector)?.textContent, selector).toContain(
      words,
    ),
  );
}

async function openSettings(options: MapCairnOptions) {
  const element = container();
  await drawn(mountOn(element, harness(), { tools: ["settings"], ...options }));
  (await button(element, "Settings")).click();
  const help = await find(element, '[data-testid="sheet-section-help"]');
  // The section's words follow the section, so what a test then reads, or finds missing, is drawn.
  await vi.waitFor(() => expect(help.textContent).not.toBe(""));
  return element;
}

describe("the notes", () => {
  it("shows the privacy note under Privacy, and a link to the policy when the page names one", async () => {
    const element = await openSettings({
      notes: { privacy: "This page keeps nothing about you." },
      privacyHref: "/privacy",
    });
    await vi.waitFor(() =>
      expect(element.textContent).toContain(
        "This page keeps nothing about you.",
      ),
    );
    expect(element.querySelector('a[href="/privacy"]')).not.toBeNull();
  });

  it("shows no Privacy part when the page gave neither", async () => {
    const element = await openSettings({});
    expect(element.textContent).not.toContain("Privacy");
  });

  it("reads a message key in the map's language and any other text as written", async () => {
    const element = await openSettings({
      notes: { privacy: "settings.privacy.default" },
    });
    expect(element.textContent).not.toContain("settings.privacy.default");
    await textIs(
      element,
      '[data-testid="settings-privacy-note"]',
      EN_GB_CATALOGUE["settings.privacy.default"],
    );
  });

  it("reads a message key in the language the map shows", async () => {
    const element = await openSettings({
      notes: { privacy: "settings.privacy.default" },
      languages: [
        {
          tag: "af",
          label: "Afrikaans",
          messages: {
            "settings.privacy.default": "Niks word oor jou gehou nie.",
          },
        },
      ],
      language: "af",
    });
    await textIs(
      element,
      '[data-testid="settings-privacy-note"]',
      "Niks word oor jou gehou nie.",
    );
  });

  it("puts the routing note under the directions buttons", async () => {
    const element = container();
    await drawn(
      mountOn(element, harness(), {
        tools: ["directions"],
        notes: { routing: "Routes come from the depot's server." },
        services: { routing: new FakeRoutingProvider() },
      }),
    );
    (await button(element, "Directions")).click();
    await textIs(
      element,
      '[data-testid="directions-note"]',
      "Routes come from the depot's server.",
    );
  });

  it("puts the pin lookup note under the address lookup", async () => {
    const element = container();
    await drawn(
      mountOn(element, harness(), {
        tools: ["layers"],
        notes: { pinLookup: "Lookups go to the depot's geocoder." },
      }),
    );
    (await button(element, "Layers")).click();
    (await find(element, '[data-testid="drop-pin-button"]')).click();
    await textIs(
      element,
      '[data-testid="pin-lookup-note"]',
      "Lookups go to the depot's geocoder.",
    );
  });
});

describe("the About block and the credits link", () => {
  const about = {
    heading: "About this map",
    text: "Open source, from the depot.",
    link: { href: "https://example.org/source", label: "Source code" },
    homeLink: { href: "/about", label: "About the depot" },
  };

  it("shows the About block in Help, with its links", async () => {
    const element = await openSettings({ about });
    await vi.waitFor(() => {
      expect(element.textContent).toContain("About this map");
      expect(element.textContent).toContain("Open source, from the depot.");
    });
    await textHas(
      element,
      'a[href="https://example.org/source"]',
      "Source code",
    );
    expect(element.querySelector('a[href="/about"]')).not.toBeNull();
  });

  it("shows no About block when the page gave none", async () => {
    const element = await openSettings({});
    expect(element.textContent).not.toContain("About this map");
  });

  it("lists the credits link after the credits", async () => {
    const element = container();
    await drawn(
      mountOn(element, harness(), {
        creditsLink: { href: "/about", label: "About the depot" },
      }),
    );
    (await button(element, "Map credits")).click();
    await textIs(element, 'a[href="/about"]', "About the depot");
  });

  it("lists the page's further links in Help, in order", async () => {
    const element = await openSettings({
      about: {
        ...about,
        links: [
          { href: "https://docs.example.org/", label: "Docs" },
          { href: "/blog", label: "Blog" },
        ],
      },
    });
    const anchors = [
      ...element.querySelectorAll('[data-testid="help-about"] a'),
    ].map((anchor) => anchor.textContent?.trim());
    expect(anchors.slice(0, 3)).toEqual(["About the depot", "Docs", "Blog"]);
    expect(element.querySelector('a[href="/blog"]')).not.toBeNull();
  });

  it("refuses a further link with no name, a bad address or a list that is not one", () => {
    const refuse = (links: unknown, property: RegExp) =>
      expect(() =>
        mountOn(container(), harness(), {
          about: { ...about, links } as MapCairnOptions["about"],
        }),
      ).toThrow(property);
    refuse("docs", /about\.links must be an array/);
    refuse([{ href: "/blog", label: "" }], /about\.links\[0\]\.label/);
    refuse(
      [{ href: "/blog", label: "Blog" }, { label: "Docs" }],
      /about\.links\[1\]\.href/,
    );
  });

  it("takes a path for the page's own link but refuses one for the link out", async () => {
    const element = await openSettings({
      about: { ...about, homeLink: { href: "/home", label: "Home path" } },
    });
    expect(element.querySelector('a[href="/home"]')).not.toBeNull();
    expect(() =>
      mountOn(container(), harness(), {
        about: { ...about, link: { href: "/source", label: "Source path" } },
      }),
    ).toThrow(/about\.link\.href must be an http or https address/);
  });
});

describe("an address a page gives that is not a path on its site or a web address", () => {
  const hostile = [
    "javascript:alert(1)",
    "JaVaScRiPt:alert(1)",
    "data:text/html,x",
    "//evil.example",
    "/\\evil.example",
    "mailto:a@b.example",
  ];
  const draws = (element: HTMLElement, href: string) =>
    [...element.querySelectorAll("a")].some(
      (anchor) => anchor.getAttribute("href") === href,
    );
  const refuses = (options: MapCairnOptions, property: string) => {
    expect(() => mountOn(container(), harness(), options)).toThrow(
      MapCairnError,
    );
    expect(() => mountOn(container(), harness(), options)).toThrow(
      new RegExp(property.replace(/[.[\]]/g, "\\$&")),
    );
  };

  it.each(hostile)("refuses %s as the privacy address", (href) => {
    refuses({ privacyHref: href }, "privacyHref");
  });

  it.each(hostile)(
    "refuses %s as an About link or its own-page link",
    (href) => {
      const about = {
        heading: "About",
        text: "Text",
        link: { href: "https://example.org", label: "Out" },
      };
      refuses(
        { about: { ...about, link: { href, label: "Out" } } },
        "about.link.href",
      );
      refuses(
        { about: { ...about, homeLink: { href, label: "Home" } } },
        "about.homeLink.href",
      );
    },
  );

  it.each(hostile)("refuses %s as a further About link", (href) => {
    refuses(
      {
        about: {
          heading: "About",
          text: "Text",
          link: { href: "https://example.org", label: "Out" },
          links: [
            { href: "/blog", label: "Blog" },
            { href, label: "Bad" },
          ],
        },
      },
      "about.links[1].href",
    );
  });

  it.each(hostile)("refuses %s as the credits link", (href) => {
    refuses({ creditsLink: { href, label: "About" } }, "creditsLink.href");
  });

  it("still draws the privacy link for a path and for a web address", async () => {
    for (const href of ["/privacy", "https://example.org/privacy"]) {
      const element = await openSettings({ privacyHref: href });
      expect(draws(element, href), href).toBe(true);
    }
  });
});

describe("what it refuses", () => {
  it.each([
    ["notes that are not an object", { notes: "text" }, /notes/],
    ["a note that is not text", { notes: { privacy: 3 } }, /notes\.privacy/],
    [
      "an About block with no link",
      { about: { heading: "h", text: "t" } },
      /about\.link/,
    ],
    [
      "a link with no address",
      { creditsLink: { label: "x" } },
      /creditsLink\.href/,
    ],
    ["a privacy address that is not text", { privacyHref: 4 }, /privacyHref/],
    [
      "an engine notice with no words for a stop",
      { engineNotice: { failed: "x" } },
      /engineNotice\.stopped/,
    ],
    [
      "an engine notice with empty words",
      { engineNotice: { failed: " ", stopped: "x" } },
      /engineNotice\.failed cannot be empty/,
    ],
    [
      "an empty About heading",
      {
        about: {
          heading: "",
          text: "t",
          link: { href: "https://a.example", label: "a" },
        },
      },
      /about\.heading cannot be empty/,
    ],
    [
      "a nameless About link",
      {
        about: {
          heading: "h",
          text: "t",
          link: { href: "https://a.example", label: "" },
        },
      },
      /about\.link\.label cannot be empty/,
    ],
    [
      "a credits link with no address",
      { creditsLink: { href: "", label: "x" } },
      /creditsLink\.href cannot be empty/,
    ],
  ])("%s", (_why, options, pattern) => {
    expect(() =>
      mountOn(container(), harness(), options as unknown as MapCairnOptions),
    ).toThrow(MapCairnError);
    expect(() =>
      mountOn(container(), harness(), options as unknown as MapCairnOptions),
    ).toThrow(pattern);
  });
});

describe("the notice for a map that cannot run", () => {
  const engineNotice = {
    failed: "The map could not start.",
    stopped: "The map stopped working.",
    action: "Reload the page",
  };
  const notice = '[data-testid="engine-error"]';

  async function withAdapters(options: MapCairnOptions) {
    const tools = harness();
    const element = container();
    const handle = mountOn(element, tools, options);
    await drawn(handle);
    return { element, handle, adapter: tools.adapters[0] as FakeMapAdapter };
  }

  it("says the map stopped, in the host's words, once the engine stops after it loaded", async () => {
    const { element, adapter } = await withAdapters({ engineNotice });
    adapter.simulateFatalError();
    const shown = await find(element, notice);
    // The status element fills its text two animation frames after it is drawn.
    await vi.waitFor(() =>
      expect(shown.textContent).toContain("The map stopped working."),
    );
    expect(shown.querySelector('[role="alert"]')).not.toBeNull();
  });

  it("says the map could not start in other words", async () => {
    const tools = harness((onCreate) => () => {
      const adapter = createFakeMapAdapterFactory(onCreate)();
      (adapter as unknown as { mount: () => Promise<void> }).mount = () =>
        Promise.reject(new MapEngineError("load-failed"));
      return adapter;
    });
    const element = container();
    vi.spyOn(console, "error").mockImplementation(() => {});
    const handle = mountOn(element, tools, { engineNotice });
    await expect(handle.ready).rejects.toBeInstanceOf(MapEngineError);
    // The element fills its text two animation frames after it is drawn.
    await vi.waitFor(() =>
      expect(element.querySelector(notice)?.textContent).toContain(
        "The map could not start.",
      ),
    );
  });

  it("draws nothing when the page gave no words, as before", async () => {
    const { element, adapter } = await withAdapters({});
    adapter.simulateFatalError();
    await vi.waitFor(() =>
      expect(element.querySelector('[data-state="error"]')).not.toBeNull(),
    );
    expect(element.querySelector(notice)).toBeNull();
  });

  it.each([undefined, "", "   "])(
    "offers no action for an action of %j",
    async (action) => {
      const { element, adapter } = await withAdapters({
        engineNotice: { failed: "x", stopped: "Stopped.", action },
      });
      adapter.simulateFatalError();
      const shown = await find(element, notice);
      const buttons = [...shown.querySelectorAll("button")];
      expect(buttons).toHaveLength(1);
      expect(buttons[0]?.getAttribute("aria-label")).toBe("Dismiss");
    },
  );

  it("says so, and does nothing else, when the page's action is pressed", async () => {
    const reload = vi.fn();
    vi.stubGlobal("location", { ...window.location, reload });
    const { element, adapter, handle } = await withAdapters({ engineNotice });
    const pressed = vi.fn();
    handle.on("noticeaction", pressed);
    adapter.simulateFatalError();
    const shown = await find(element, notice);
    const press = [...shown.querySelectorAll("button")].find(
      (candidate) => candidate.textContent === "Reload the page",
    );
    press?.click();
    expect(pressed).toHaveBeenCalledExactlyOnceWith({ notice: "engine" });
    expect(reload).not.toHaveBeenCalled();
    vi.unstubAllGlobals();
  });

  it("goes when it is dismissed", async () => {
    const { element, adapter } = await withAdapters({ engineNotice });
    adapter.simulateFatalError();
    const shown = await find(element, notice);
    const dismiss = shown.querySelector<HTMLElement>(
      'button[aria-label="Dismiss"]',
    );
    dismiss?.click();
    await vi.waitFor(() => expect(element.querySelector(notice)).toBeNull());
  });
});
