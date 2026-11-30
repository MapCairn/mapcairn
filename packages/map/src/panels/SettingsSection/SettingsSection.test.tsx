// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import {
  createFakeServices,
  createLanguageCatalogue,
  EN_GB_CATALOGUE,
  FakeDevicePreferences,
  FakeMessageCatalogue,
  type LanguageOption,
  MemorySettingsStore,
  type MessageCatalogue,
  type Settings,
} from "@mapcairn/core";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
} from "@testing-library/react";
import { createRef } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { privateElements } from "../../lit/privateElements";
import { ServicesProvider } from "../../services";
import { LiveRegionProvider } from "../../ui/LiveRegion";
import { SettingsSection, type SettingsSectionProps } from "./SettingsSection";
import type { SettingsSectionElement } from "./SettingsSectionElement";

/*
 * What Settings draws is in `SettingsSectionElement.test.ts`, what it says and
 * which parts it has in `settingsContent.test.ts`, and the language rules in
 * `languageControl.test.ts` and `lit/focusClaim.test.ts`. These cases cover what
 * the React part reads from the services, hands the element, and does with what
 * the element reports. The controls inside the element draw a microtask after
 * it does, so each case lets them.
 */

const DEFAULT_PRIVACY_NOTE = EN_GB_CATALOGUE["settings.privacy.default"];

interface Options {
  readonly finePointer?: boolean;
  readonly persistent?: boolean;
  readonly initial?: Partial<Settings>;
  readonly props?: SettingsSectionProps;
  readonly languages?: readonly LanguageOption[];
  readonly messages?: FakeMessageCatalogue;
  readonly browserLanguages?: readonly string[];
  readonly load?: (tag: string) => MessageCatalogue | Promise<MessageCatalogue>;
}

async function renderSettings({
  finePointer = true,
  persistent = true,
  initial,
  props,
  languages,
  messages,
  browserLanguages = [],
  load = (tag) => new FakeMessageCatalogue({ language: tag }),
}: Options = {}) {
  const settings = new MemorySettingsStore({ persistent, initial });
  const preferences = new FakeDevicePreferences({
    finePointer,
    languages: browserLanguages,
  });
  const services = createFakeServices({
    settings,
    preferences,
    ...(messages ? { messages } : {}),
    languages: languages
      ? createLanguageCatalogue(languages, "en-GB", load)
      : undefined,
  });
  const wrap = (next: SettingsSectionProps | undefined) => (
    <ServicesProvider services={services}>
      <LiveRegionProvider>
        <SettingsSection {...next} />
      </LiveRegionProvider>
    </ServicesProvider>
  );
  const view = render(wrap(props));
  await settle();
  return {
    ...view,
    settings,
    preferences,
    services,
    rerenderWith: async (next: SettingsSectionProps) => {
      view.rerender(wrap(next));
      await settle();
    },
  };
}

/** Lets the controls inside the element draw. */
const settle = () => act(async () => {});

const press = (target: Element) =>
  act(async () => {
    fireEvent.click(target);
  });

const zoomSwitch = () =>
  screen.getByRole("switch", { name: "Show zoom buttons" });
const option = (group: string, value: string) =>
  screen.getByTestId(`${group}-option-${value}`);
const checked = (group: string, value: string) =>
  option(group, value).getAttribute("aria-checked");
const element = () =>
  screen.getByTestId("sheet-section-settings")
    .parentElement as SettingsSectionElement;

const TWO_LANGUAGES: readonly LanguageOption[] = [
  { tag: "en-GB", label: "English" },
  { tag: "af", label: "Afrikaans" },
];

describe("SettingsSection", () => {
  afterEach(() => {
    cleanup();
    document.documentElement.removeAttribute("dir");
    vi.restoreAllMocks();
  });

  describe("the section", () => {
    it("is a region named Settings with an h3, and Privacy at h4", async () => {
      await renderSettings();

      expect(screen.getByRole("region", { name: "Settings" })).toBe(
        screen.getByTestId("sheet-section-settings"),
      );
      expect(
        screen.getByRole("heading", { name: "Settings", level: 3 }),
      ).toBeInTheDocument();
      expect(
        screen.getByRole("heading", { name: "Privacy", level: 4 }),
      ).toBeInTheDocument();
    });

    it("follows the heading level it is given, and when it changes", async () => {
      const { rerenderWith } = await renderSettings({
        props: { headingLevel: 4 },
      });
      expect(
        screen.getByRole("heading", { name: "Privacy", level: 5 }),
      ).toBeInTheDocument();

      await rerenderWith({ headingLevel: 5 });

      expect(
        screen.getByRole("heading", { name: "Settings", level: 5 }),
      ).toBeInTheDocument();
    });

    it("gives the sheet the heading to focus, as soon as the section is drawn", async () => {
      const seen: (HTMLElement | null)[] = [];
      const headingRef = (drawn: HTMLHeadingElement | null) => {
        seen.push(drawn);
      };

      await renderSettings({ props: { headingRef } });

      const heading = screen.getByRole("heading", {
        name: "Settings",
        level: 3,
      });
      expect(seen.at(-1)).toBe(heading);
      heading.focus();
      expect(document.activeElement).toBe(heading);
    });

    it("does not call a callback ref again when the section re-renders with the same props", async () => {
      const headingRef = vi.fn();
      const { rerenderWith } = await renderSettings({ props: { headingRef } });
      expect(headingRef).toHaveBeenCalledTimes(1);

      await rerenderWith({ headingRef });
      await rerenderWith({ headingRef });

      expect(headingRef).toHaveBeenCalledTimes(1);
    });

    it("fills an object ref with the heading, and hands over the new one when its level changes", async () => {
      const headingRef = createRef<HTMLHeadingElement>();
      const { rerenderWith } = await renderSettings({
        props: { headingRef },
      });
      expect(headingRef.current).toBe(
        screen.getByRole("heading", { name: "Settings", level: 3 }),
      );

      await rerenderWith({ headingRef, headingLevel: 4 });

      expect(headingRef.current).toBe(
        screen.getByRole("heading", { name: "Settings", level: 4 }),
      );
    });

    it("clears the heading ref when it goes", async () => {
      const headingRef = createRef<HTMLHeadingElement>();
      const { unmount } = await renderSettings({ props: { headingRef } });

      unmount();

      expect(headingRef.current).toBeNull();
    });

    it("draws nothing until the private elements have arrived, then draws", async () => {
      const state = vi
        .spyOn(privateElements, "state")
        .mockReturnValue({ status: "loading" });
      const seen: (HTMLElement | null)[] = [];
      const headingRef = (drawn: HTMLHeadingElement | null) => {
        seen.push(drawn);
      };
      const { rerenderWith } = await renderSettings({
        props: { headingRef },
      });

      expect(screen.queryByTestId("sheet-section-settings")).toBeNull();
      expect(seen.at(-1)).toBeNull();

      state.mockRestore();
      await rerenderWith({ headingRef });

      expect(
        screen.getByRole("region", { name: "Settings" }),
      ).toBeInTheDocument();
      expect(seen.at(-1)).toBe(
        screen.getByRole("heading", { name: "Settings" }),
      );
    });

    it("is drawn by an element that adds no box", async () => {
      await renderSettings();

      expect(element().localName).toMatch(/^mapcairn-settings-\d+$/);
      expect(element().className).not.toBe("");
    });

    it("does not draw the element again when it re-renders with equal inputs", async () => {
      const loaded = privateElements.state();
      const tag = loaded.status === "ready" ? loaded.value.settings : "";
      const prototype = customElements.get(tag)?.prototype as {
        render: () => unknown;
      };
      const drawing = vi.spyOn(prototype, "render");
      const { rerenderWith } = await renderSettings({
        languages: TWO_LANGUAGES,
        props: { privacyHref: "/privacy", privacyNote: "Note" },
      });
      const drawn = drawing.mock.calls.length;

      await rerenderWith({ privacyHref: "/privacy", privacyNote: "Note" });
      await rerenderWith({ privacyHref: "/privacy", privacyNote: "Note" });

      expect(drawing.mock.calls.length).toBe(drawn);
      await rerenderWith({ privacyHref: "/privacy", privacyNote: "Other" });
      expect(drawing.mock.calls.length).toBeGreaterThan(drawn);
    });

    it("hands the page's reading direction to the controls, and follows a change", async () => {
      document.documentElement.setAttribute("dir", "rtl");
      await renderSettings();
      expect(screen.getByTestId("theme-option")).toHaveAttribute("dir", "rtl");

      await act(async () => {
        document.documentElement.setAttribute("dir", "ltr");
      });

      expect(screen.getByTestId("theme-option")).toHaveAttribute("dir", "ltr");
    });

    it("speaks the catalogue's language", async () => {
      await renderSettings({
        messages: new FakeMessageCatalogue({
          language: "af",
          overrides: {
            "settings.title": "Instellings",
            "settings.theme.dark": "Donker",
          },
        }),
      });

      expect(
        screen.getByRole("region", { name: "Instellings" }),
      ).toBeInTheDocument();
      expect(option("theme", "dark")).toHaveTextContent("Donker");
    });
  });

  describe("theme", () => {
    it("shows the stored choice as selected", async () => {
      await renderSettings({ initial: { theme: "dark" } });

      expect(checked("theme", "dark")).toBe("true");
      expect(checked("theme", "system")).toBe("false");
    });

    it("stores the choice and applies it to the document", async () => {
      const { settings, services } = await renderSettings();

      await press(option("theme", "dark"));

      expect(settings.get().theme).toBe("dark");
      expect(services.fakes.theme.appliedTheme).toBe("dark");
      expect(checked("theme", "dark")).toBe("true");
    });
  });

  describe("units", () => {
    it("shows the stored units, metric by default", async () => {
      await renderSettings();
      expect(checked("units", "metric")).toBe("true");
      cleanup();

      await renderSettings({ initial: { units: "imperial" } });
      expect(checked("units", "imperial")).toBe("true");
    });

    it("stores the choice", async () => {
      const { settings } = await renderSettings();

      await press(option("units", "imperial"));

      expect(settings.get().units).toBe("imperial");
      expect(checked("units", "imperial")).toBe("true");
    });
  });

  describe("map shape", () => {
    it("is flat by default, and shows the stored shape", async () => {
      await renderSettings();
      expect(checked("projection", "flat")).toBe("true");
      cleanup();

      await renderSettings({ initial: { projection: "globe" } });
      expect(checked("projection", "globe")).toBe("true");
    });

    it("stores the choice and announces it once, politely", async () => {
      const { settings } = await renderSettings();

      await press(option("projection", "globe"));

      expect(settings.get().projection).toBe("globe");
      expect(checked("projection", "globe")).toBe("true");
      expect(screen.getByTestId("live-region-polite")).toHaveTextContent(
        "Map shape: globe",
      );
      expect(screen.getByTestId("live-region-assertive")).toBeEmptyDOMElement();
    });

    it("asks the catalogue for the announcement, by key", async () => {
      const { services } = await renderSettings();

      await press(option("projection", "globe"));

      expect(services.fakes.messages.calls).toContainEqual({
        key: "announce.projection.globe",
        params: {},
      });
    });

    it("announces a change back to flat", async () => {
      await renderSettings({ initial: { projection: "globe" } });

      await press(option("projection", "flat"));

      expect(screen.getByTestId("live-region-polite")).toHaveTextContent(
        "Map shape: flat",
      );
    });

    it("does not announce a change of theme or units", async () => {
      await renderSettings();

      await press(option("theme", "dark"));
      await press(option("units", "imperial"));

      expect(screen.getByTestId("live-region-polite")).toBeEmptyDOMElement();
    });
  });

  describe("language", () => {
    it("shows no switcher when the host offers no languages to choose between", async () => {
      await renderSettings();
      expect(screen.queryByRole("radiogroup", { name: "Language" })).toBeNull();
      cleanup();

      await renderSettings({
        languages: [{ tag: "en-GB", label: "English" }],
      });
      expect(screen.queryByRole("radiogroup", { name: "Language" })).toBeNull();
    });

    it("offers Automatic and each language, Automatic selected for a browser that follows", async () => {
      await renderSettings({ languages: TWO_LANGUAGES });

      expect(
        screen
          .getAllByRole("radio")
          .filter((radio) => radio.dataset.testid?.startsWith("language"))
          .map((radio) => radio.textContent),
      ).toEqual(["Automatic", "English", "Afrikaans"]);
      expect(checked("language", "auto")).toBe("true");
    });

    it("shows the stored language as selected", async () => {
      await renderSettings({
        languages: TWO_LANGUAGES,
        initial: { language: "af" },
      });

      expect(checked("language", "af")).toBe("true");
    });

    it("shows Automatic for a stored language the host does not offer", async () => {
      await renderSettings({
        languages: TWO_LANGUAGES,
        initial: { language: "fr" },
      });

      expect(checked("language", "auto")).toBe("true");
    });

    it("stores the chosen language, and null again for Automatic", async () => {
      const { settings } = await renderSettings({ languages: TWO_LANGUAGES });

      await press(option("language", "af"));
      expect(settings.get().language).toBe("af");
      expect(checked("language", "af")).toBe("true");

      await press(option("language", "auto"));
      expect(settings.get().language).toBeNull();
    });

    it("asks for its label and Automatic by key", async () => {
      const { services } = await renderSettings({ languages: TWO_LANGUAGES });

      expect(services.fakes.messages.calls.map((call) => call.key)).toEqual(
        expect.arrayContaining([
          "settings.language.label",
          "settings.language.auto",
        ]),
      );
    });
  });

  describe("a failed language load", () => {
    const OFFLINE = () => Promise.reject(new Error("offline"));
    const failedLoad = (state: { offline: boolean }) => (tag: string) =>
      tag === "af" && state.offline
        ? OFFLINE()
        : new FakeMessageCatalogue({
            language: tag,
            overrides: tag === "af" ? { "settings.title": "Instellings" } : {},
          });

    const renderFailed = async () => {
      vi.spyOn(console, "warn").mockImplementation(() => {});
      const state = { offline: true };
      const view = await renderSettings({
        languages: TWO_LANGUAGES,
        initial: { language: "af" },
        load: failedLoad(state),
      });
      await settle();
      return { ...view, state };
    };

    const tryAgain = () => screen.getByRole("button", { name: "Try again" });

    it("shows no status when nothing has failed", async () => {
      await renderSettings({ languages: TWO_LANGUAGES });

      expect(screen.queryByTestId("language-status")).toBeNull();
      expect(screen.queryByRole("button", { name: "Try again" })).toBeNull();
    });

    it("says which language failed, in the language on screen, with a Try again button", async () => {
      await renderFailed();

      expect(screen.getByTestId("language-status")).toHaveTextContent(
        "Afrikaans could not be loaded.",
      );
      expect(tryAgain()).toBeInTheDocument();
      expect(screen.getByRole("heading", { name: "Settings" })).toBeVisible();
    });

    it("shows the language the interface is in as selected, not the one that failed", async () => {
      await renderFailed();

      expect(checked("language", "en-GB")).toBe("true");
      expect(checked("language", "af")).toBe("false");
    });

    it("announces the failure once, politely", async () => {
      await renderFailed();

      expect(screen.getByTestId("live-region-polite")).toHaveTextContent(
        "Afrikaans could not be loaded.",
      );
      expect(screen.getByTestId("live-region-assertive")).toBeEmptyDOMElement();
    });

    it("does not announce it again when the section draws again", async () => {
      const { rerenderWith } = await renderFailed();
      const region = screen.getByTestId("live-region-polite");
      expect(region).toHaveTextContent("Afrikaans could not be loaded.");

      await act(async () => {
        region.textContent = "";
      });
      await rerenderWith({ privacyNote: "Another note." });

      expect(region).toBeEmptyDOMElement();
    });

    it("retries with the button, swaps the language in and removes the status", async () => {
      const { state } = await renderFailed();
      state.offline = false;

      await press(tryAgain());
      await settle();

      expect(screen.queryByTestId("language-status")).toBeNull();
      expect(
        screen.getByRole("heading", { name: "Instellings" }),
      ).toBeVisible();
      expect(checked("language", "af")).toBe("true");
    });

    it("keeps the status and the button when the retry fails too", async () => {
      await renderFailed();

      await press(tryAgain());
      await settle();

      expect(screen.getByTestId("language-status")).toHaveTextContent(
        "Afrikaans could not be loaded.",
      );
      expect(tryAgain()).not.toHaveAttribute("aria-busy", "true");
    });

    it("moves focus to the selected language when a retry from the button succeeds", async () => {
      const { state } = await renderFailed();
      state.offline = false;
      const retry = tryAgain();
      retry.focus();

      await press(retry);
      await settle();

      expect(option("language", "af")).toHaveFocus();
    });

    it("leaves focus alone when the person had moved on before the language loaded", async () => {
      const { state } = await renderFailed();
      state.offline = false;
      option("theme", "light").focus();

      await press(tryAgain());
      await settle();

      expect(option("theme", "light")).toHaveFocus();
    });

    it("marks the button busy while the retry is under way, and keeps focus on it", async () => {
      let finish!: (catalogue: MessageCatalogue) => void;
      vi.spyOn(console, "warn").mockImplementation(() => {});
      let first = true;
      await renderSettings({
        languages: TWO_LANGUAGES,
        initial: { language: "af" },
        load: (tag) => {
          if (tag !== "af") {
            return new FakeMessageCatalogue({ language: tag });
          }
          if (first) {
            first = false;
            return OFFLINE();
          }
          return new Promise<MessageCatalogue>((resolve) => {
            finish = resolve;
          });
        },
      });
      await settle();
      const retry = tryAgain();
      retry.focus();

      await press(retry);

      expect(tryAgain()).toBe(retry);
      expect(retry).toHaveAttribute("aria-busy", "true");
      expect(retry).toHaveFocus();
      await act(async () => {
        finish(new FakeMessageCatalogue({ language: "af" }));
      });
      await settle();
      expect(screen.queryByTestId("language-status")).toBeNull();
    });

    it("retries when the person chooses the language that failed again", async () => {
      const { state, settings } = await renderFailed();
      state.offline = false;

      await press(option("language", "af"));
      await settle();

      expect(settings.get().language).toBe("af");
      expect(screen.queryByTestId("language-status")).toBeNull();
      expect(checked("language", "af")).toBe("true");
    });

    it("stores Afrikaans and retries when it failed through Automatic and the person picks it", async () => {
      vi.spyOn(console, "warn").mockImplementation(() => {});
      const state = { offline: true };
      const { settings } = await renderSettings({
        languages: TWO_LANGUAGES,
        browserLanguages: ["af"],
        load: failedLoad(state),
      });
      await settle();
      expect(screen.getByTestId("language-status")).toBeInTheDocument();
      state.offline = false;

      await press(option("language", "af"));
      await settle();

      expect(settings.get().language).toBe("af");
      expect(screen.queryByTestId("language-status")).toBeNull();
      expect(checked("language", "af")).toBe("true");
    });

    it("goes when the person chooses Automatic and the browser resolves to a language already on screen", async () => {
      await renderFailed();

      await press(option("language", "auto"));
      await settle();

      expect(screen.queryByTestId("language-status")).toBeNull();
    });

    it("asks for the failure's words by key, with the language named", async () => {
      vi.spyOn(console, "warn").mockImplementation(() => {});
      const { services } = await renderSettings({
        languages: TWO_LANGUAGES,
        initial: { language: "af" },
        load: failedLoad({ offline: true }),
      });
      await settle();

      expect(services.fakes.messages.calls).toContainEqual({
        key: "settings.language.loadFailed",
        params: { language: "Afrikaans" },
      });
      expect(services.fakes.messages.calls.map((call) => call.key)).toContain(
        "settings.language.tryAgain",
      );
    });
  });

  describe("zoom buttons", () => {
    it("is a switch with the explanation as its description", async () => {
      await renderSettings();

      expect(zoomSwitch()).toBe(screen.getByTestId("zoom-buttons-switch"));
      expect(zoomSwitch()).toHaveAccessibleDescription(
        "On by default with a mouse, off on touch screens.",
      );
    });

    it("is on by default with a fine pointer, off on touch", async () => {
      await renderSettings({ finePointer: true });
      expect(zoomSwitch()).toBeChecked();
      cleanup();

      await renderSettings({ finePointer: false });
      expect(zoomSwitch()).not.toBeChecked();
    });

    it("follows the device default live while nothing is stored", async () => {
      const { preferences } = await renderSettings({ finePointer: true });

      await act(async () => preferences.set({ finePointer: false }));

      expect(zoomSwitch()).not.toBeChecked();
    });

    it("stores an explicit true when turned on, and keeps it on every device", async () => {
      const { settings, preferences } = await renderSettings({
        finePointer: false,
      });

      await press(zoomSwitch());

      expect(settings.get().zoomButtons).toBe(true);
      expect(zoomSwitch()).toHaveAttribute("data-state", "checked");
      await act(async () => preferences.set({ finePointer: true }));
      await act(async () => preferences.set({ finePointer: false }));
      expect(zoomSwitch()).toHaveAttribute("data-state", "checked");
      expect(zoomSwitch()).toBeChecked();
    });

    it("stores an explicit false when turned off with a fine pointer", async () => {
      const { settings } = await renderSettings({ finePointer: true });

      await press(zoomSwitch());

      expect(settings.get().zoomButtons).toBe(false);
      expect(zoomSwitch()).toHaveAttribute("data-state", "unchecked");
      expect(zoomSwitch()).not.toBeChecked();
    });

    it("shows a stored false even with a fine pointer", async () => {
      await renderSettings({
        finePointer: true,
        initial: { zoomButtons: false },
      });

      expect(zoomSwitch()).not.toBeChecked();
    });

    it("is toggled by clicking its label", async () => {
      const { settings } = await renderSettings({ finePointer: false });

      await press(screen.getByText("Show zoom buttons"));

      expect(settings.get().zoomButtons).toBe(true);
    });
  });

  describe("the not-saved note", () => {
    it("is absent when settings are remembered", async () => {
      await renderSettings({ persistent: true });

      expect(screen.queryByTestId("settings-not-saved")).toBeNull();
    });

    it("is there when storage is blocked, and asked for by key then only", async () => {
      const { services } = await renderSettings({ persistent: false });

      expect(screen.getByTestId("settings-not-saved")).toHaveTextContent(
        "Changes will not be remembered on this device.",
      );
      expect(services.fakes.messages.calls.map((call) => call.key)).toContain(
        "settings.notSaved",
      );
    });
  });

  describe("privacy", () => {
    it("shows the catalogue's default, which names no provider", async () => {
      await renderSettings();

      expect(screen.getByTestId("settings-privacy-note")).toHaveTextContent(
        DEFAULT_PRIVACY_NOTE,
      );
      expect(DEFAULT_PRIVACY_NOTE).not.toMatch(
        /Nominatim|OpenStreetMap|MapCairn/,
      );
    });

    it("looks the default up in the active catalogue", async () => {
      await renderSettings({
        messages: new FakeMessageCatalogue({
          language: "af",
          overrides: {
            "settings.privacy.default": "Die beleid sê wat gestuur word.",
          },
        }),
      });

      expect(screen.getByTestId("settings-privacy-note")).toHaveTextContent(
        "Die beleid sê wat gestuur word.",
      );
      expect(screen.queryByText(DEFAULT_PRIVACY_NOTE)).toBeNull();
    });

    it("shows the host's own note in place of the default, and takes it away again", async () => {
      const { rerenderWith } = await renderSettings({
        props: { privacyNote: "Searching sends your query to Example." },
      });
      expect(screen.getByTestId("settings-privacy-note")).toHaveTextContent(
        "Searching sends your query to Example.",
      );
      expect(screen.queryByText(DEFAULT_PRIVACY_NOTE)).toBeNull();

      await rerenderWith({});

      expect(screen.getByTestId("settings-privacy-note")).toHaveTextContent(
        DEFAULT_PRIVACY_NOTE,
      );
    });

    it.each([
      ["an empty note", ""],
      ["null", null],
    ])(
      "shows no statement for %s, not the default, and keeps the link",
      async (_name, privacyNote) => {
        await renderSettings({ props: { privacyNote } });

        expect(
          screen.getByTestId("settings-privacy-note"),
        ).toBeEmptyDOMElement();
        expect(screen.queryByText(DEFAULT_PRIVACY_NOTE)).toBeNull();
        expect(
          screen.getByRole("link", { name: "Read the privacy policy" }),
        ).toBeInTheDocument();
      },
    );

    it("links to /privacy by default, and to the address it is given", async () => {
      const { rerenderWith } = await renderSettings();
      expect(
        screen.getByRole("link", { name: "Read the privacy policy" }),
      ).toHaveAttribute("href", "/privacy");

      await rerenderWith({ privacyHref: "/en/privacy" });

      expect(
        screen.getByRole("link", { name: "Read the privacy policy" }),
      ).toHaveAttribute("href", "/en/privacy");
    });

    it.each([
      "javascript:alert(1)",
      "data:text/html,x",
      "//evil.example",
      "/\\evil.example",
    ])("draws no link for %s", async (href) => {
      await renderSettings({
        props: { privacyHref: href, privacyNote: "Host note." },
      });

      expect(
        screen.queryByRole("link", { name: "Read the privacy policy" }),
      ).toBeNull();
    });

    it("shows no link for an empty address, and keeps the statement", async () => {
      await renderSettings({
        props: { privacyHref: "", privacyNote: "Host note." },
      });

      expect(
        screen.queryByRole("link", { name: "Read the privacy policy" }),
      ).toBeNull();
      expect(screen.getByTestId("settings-privacy-note")).toHaveTextContent(
        "Host note.",
      );
    });

    it("shows no Privacy subsection with neither a link nor a statement", async () => {
      await renderSettings({ props: { privacyHref: "", privacyNote: null } });

      expect(screen.queryByRole("heading", { name: "Privacy" })).toBeNull();
      expect(screen.queryByTestId("settings-privacy-note")).toBeNull();
    });
  });

  describe("message catalogue", () => {
    it("asks for its text and labels by key, with no parameters, not by writing the text inline", async () => {
      const { services } = await renderSettings();

      const keys = services.fakes.messages.calls.map((call) => call.key);
      expect(keys).toEqual(
        expect.arrayContaining([
          "settings.title",
          "settings.theme.label",
          "settings.theme.system",
          "settings.theme.light",
          "settings.theme.dark",
          "settings.units.label",
          "settings.units.metric",
          "settings.units.imperial",
          "settings.mapShape.label",
          "settings.mapShape.flat",
          "settings.mapShape.globe",
          "settings.zoomButtons.label",
          "settings.zoomButtons.description",
          "settings.privacy.heading",
          "settings.privacy.link",
        ]),
      );
      for (const call of services.fakes.messages.calls) {
        expect(call.params).toEqual({});
      }
    });
  });
});
