// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { FakeMessageCatalogue, type LanguageOption } from "@mapcairn/core";
import { screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { mountElement, unmountElements } from "../../elementTestUtils";
import { definePrivateElements } from "../../lit/elements";
import type { SettingsSectionElement } from "./SettingsSectionElement";
import {
  type SettingsContentOptions,
  settingsContent,
} from "./settingsContent";

const tags = definePrivateElements();
const english = new FakeMessageCatalogue();

const TWO: readonly LanguageOption[] = [
  { tag: "en-GB", label: "English" },
  { tag: "af", label: "Afrikaans" },
];

const DEFAULTS: SettingsContentOptions = {
  offered: [],
  persistent: true,
  privacyHref: "/privacy",
  privacyNote: undefined,
};

/** What a test may set apart from the words, which `options` decide. */
interface Properties {
  readonly options?: Partial<SettingsContentOptions>;
  readonly headingLevel?: 2 | 3 | 4 | 5 | 6;
  readonly theme?: "system" | "light" | "dark";
  readonly units?: "metric" | "imperial";
  readonly projection?: "flat" | "globe";
  readonly zoomButtons?: boolean;
  readonly selectedLanguage?: string;
  readonly languageFailure?: { text: string; retrying: boolean };
  readonly direction?: "ltr" | "rtl";
}

interface Reports {
  readonly setTheme: ReturnType<typeof vi.fn>;
  readonly setUnits: ReturnType<typeof vi.fn>;
  readonly setProjection: ReturnType<typeof vi.fn>;
  readonly setZoomButtons: ReturnType<typeof vi.fn>;
  readonly chooseLanguage: ReturnType<typeof vi.fn>;
  readonly retryLanguage: ReturnType<typeof vi.fn>;
}

let made = 0;

async function mountSettings(properties: Properties = {}) {
  made += 1;
  const element = document.createElement(
    tags.settings,
  ) as SettingsSectionElement;
  element.headingId = `settings-heading-${made}`;
  element.headingLevel = properties.headingLevel ?? 3;
  element.content = settingsContent(english, {
    ...DEFAULTS,
    ...properties.options,
  });
  element.theme = properties.theme ?? "system";
  element.units = properties.units ?? "metric";
  element.projection = properties.projection ?? "flat";
  element.zoomButtons = properties.zoomButtons ?? true;
  element.selectedLanguage = properties.selectedLanguage ?? "auto";
  element.languageFailure = properties.languageFailure;
  element.direction = properties.direction ?? "ltr";
  const reports: Reports = {
    setTheme: vi.fn(),
    setUnits: vi.fn(),
    setProjection: vi.fn(),
    setZoomButtons: vi.fn(),
    chooseLanguage: vi.fn(),
    retryLanguage: vi.fn(),
  };
  Object.assign(element, reports);
  await mountElement(element);
  return { element, ...reports };
}

const FAILED = { text: "Afrikaans could not be loaded.", retrying: false };

const option = (group: string, value: string) =>
  screen.getByTestId(`${group}-option-${value}`);
const zoomSwitch = () =>
  screen.getByRole("switch", { name: "Show zoom buttons" });

describe("the private settings element", () => {
  afterEach(() => {
    unmountElements();
    vi.restoreAllMocks();
  });

  describe("the section", () => {
    it("is a region named Settings, drawn in the light DOM, with its test id on the section", async () => {
      const { element } = await mountSettings();

      const region = screen.getByRole("region", { name: "Settings" });
      expect(region).toBe(screen.getByTestId("sheet-section-settings"));
      expect(region.parentElement).toBe(element);
      expect(element.shadowRoot).toBeNull();
      expect(element.hasAttribute("style")).toBe(false);
    });

    it("names the region by an h3 that script can focus but the tab key skips", async () => {
      const { element } = await mountSettings();

      const heading = screen.getByRole("heading", {
        name: "Settings",
        level: 3,
      });
      expect(heading.getAttribute("tabindex")).toBe("-1");
      expect(element.heading).toBe(heading);
      heading.focus();
      expect(document.activeElement).toBe(heading);
    });

    it("has no heading before it has drawn, and finds it again under a new id", async () => {
      const undrawn = document.createElement(
        tags.settings,
      ) as SettingsSectionElement;
      expect(undrawn.heading).toBeNull();

      const { element } = await mountSettings();
      element.headingId = "somewhere-else";
      await element.updateComplete;

      expect(element.heading?.id).toBe("somewhere-else");
    });

    it.each([
      [2, 3],
      [4, 5],
      [6, 6],
    ] as const)(
      "puts the heading at h%i and Privacy at h%i",
      async (level, below) => {
        await mountSettings({ headingLevel: level });

        expect(
          screen.getByRole("heading", { name: "Settings", level }),
        ).toBeInTheDocument();
        expect(
          screen.getByRole("heading", { name: "Privacy", level: below }),
        ).toBeInTheDocument();
      },
    );

    it("draws the heading again at a new level when the parent changes it", async () => {
      const { element } = await mountSettings({ headingLevel: 3 });

      element.headingLevel = 4;
      await element.updateComplete;

      expect(screen.getByRole("heading", { name: "Settings", level: 4 })).toBe(
        element.heading,
      );
      expect(
        screen.queryByRole("heading", { name: "Settings", level: 3 }),
      ).toBeNull();
    });

    it("sets no style attribute of its own, apart from the segmented control's outline", async () => {
      await mountSettings({
        options: { offered: TWO, persistent: false },
        languageFailure: FAILED,
      });

      const region = screen.getByTestId("sheet-section-settings");
      expect(
        region.querySelectorAll("[style]:not([role='radiogroup'])"),
      ).toHaveLength(0);
    });

    it("hides each visible field label from assistive technology, since the controls carry the names", async () => {
      await mountSettings();
      const region = screen.getByTestId("sheet-section-settings");

      expect(
        [...region.querySelectorAll('p[aria-hidden="true"]')].map(
          (item) => item.textContent,
        ),
      ).toEqual(["Theme", "Units", "Map shape"]);
    });

    it("hides the Language label too, when there is a Language field", async () => {
      await mountSettings({ options: { offered: TWO } });
      const region = screen.getByTestId("sheet-section-settings");

      expect(
        [...region.querySelectorAll('p[aria-hidden="true"]')].map(
          (item) => item.textContent,
        ),
      ).toEqual(["Theme", "Units", "Map shape", "Language"]);
    });

    it("draws the fields in order: theme, units, map shape, language, zoom buttons", async () => {
      await mountSettings({ options: { offered: TWO } });

      const names = [
        ...screen
          .getByTestId("sheet-section-settings")
          .querySelectorAll("[role='radiogroup'], [role='switch']"),
      ].map((control) => control.getAttribute("aria-label") ?? control.id);
      expect(names.slice(0, 4)).toEqual([
        "Theme",
        "Units",
        "Map shape",
        "Language",
      ]);
      expect(
        screen
          .getByTestId("sheet-section-settings")
          .querySelectorAll("[role='switch']"),
      ).toHaveLength(1);
    });
  });

  describe("theme, units and map shape", () => {
    it.each([
      ["Theme", ["System", "Light", "Dark"]],
      ["Units", ["Metric", "Imperial"]],
      ["Map shape", ["Flat", "Globe"]],
    ])("%s is a radio group of %j", async (name, labels) => {
      await mountSettings();

      const group = screen.getByRole("radiogroup", { name });
      expect(
        within(group)
          .getAllByRole("radio")
          .map((radio) => radio.textContent),
      ).toEqual(labels);
    });

    it("gives every item a test id made of the group's and its value", async () => {
      await mountSettings();

      for (const id of [
        "theme-option-system",
        "theme-option-light",
        "theme-option-dark",
        "units-option-metric",
        "units-option-imperial",
        "projection-option-flat",
        "projection-option-globe",
      ]) {
        expect(screen.getByTestId(id)).toBeInTheDocument();
      }
      expect(screen.getByTestId("theme-option")).toBe(
        screen.getByRole("radiogroup", { name: "Theme" }),
      );
      expect(screen.getByTestId("units-option")).toBe(
        screen.getByRole("radiogroup", { name: "Units" }),
      );
      expect(screen.getByTestId("projection-option")).toBe(
        screen.getByRole("radiogroup", { name: "Map shape" }),
      );
    });

    it("shows what the parent says is chosen, and follows it", async () => {
      const { element } = await mountSettings({
        theme: "dark",
        units: "imperial",
        projection: "globe",
      });
      const checked = (group: string, value: string) =>
        option(group, value).getAttribute("aria-checked");

      expect(checked("theme", "dark")).toBe("true");
      expect(checked("theme", "system")).toBe("false");
      expect(checked("units", "imperial")).toBe("true");
      expect(checked("projection", "globe")).toBe("true");

      element.theme = "light";
      element.units = "metric";
      element.projection = "flat";
      await element.updateComplete;

      expect(checked("theme", "light")).toBe("true");
      expect(checked("units", "metric")).toBe("true");
      expect(checked("projection", "flat")).toBe("true");
    });

    it("tells the parent which theme was picked, and nothing else", async () => {
      const reports = await mountSettings();

      option("theme", "dark").click();

      expect(reports.setTheme).toHaveBeenCalledExactlyOnceWith("dark");
      expect(reports.setUnits).not.toHaveBeenCalled();
      expect(reports.setProjection).not.toHaveBeenCalled();
      expect(reports.setZoomButtons).not.toHaveBeenCalled();
      expect(reports.chooseLanguage).not.toHaveBeenCalled();
    });

    it("tells the parent which units were picked, and nothing else", async () => {
      const reports = await mountSettings();

      option("units", "imperial").click();

      expect(reports.setUnits).toHaveBeenCalledExactlyOnceWith("imperial");
      expect(reports.setTheme).not.toHaveBeenCalled();
      expect(reports.setProjection).not.toHaveBeenCalled();
    });

    it("tells the parent which map shape was picked, and nothing else", async () => {
      const reports = await mountSettings();

      option("projection", "globe").click();

      expect(reports.setProjection).toHaveBeenCalledExactlyOnceWith("globe");
      expect(reports.setTheme).not.toHaveBeenCalled();
      expect(reports.setUnits).not.toHaveBeenCalled();
    });

    it("says nothing when the chosen item is picked again", async () => {
      const reports = await mountSettings();

      option("theme", "system").click();
      option("units", "metric").click();
      option("projection", "flat").click();

      expect(reports.setTheme).not.toHaveBeenCalled();
      expect(reports.setUnits).not.toHaveBeenCalled();
      expect(reports.setProjection).not.toHaveBeenCalled();
    });

    it("calls the callback the parent has set now, not the one it had when it drew", async () => {
      const { element } = await mountSettings();
      const later = vi.fn();
      element.setTheme = later;

      option("theme", "dark").click();

      expect(later).toHaveBeenCalledExactlyOnceWith("dark");
    });

    it("does nothing when the parent has set no callbacks", async () => {
      const { element } = await mountSettings({
        options: { offered: TWO },
        languageFailure: FAILED,
      });
      for (const name of [
        "setTheme",
        "setUnits",
        "setProjection",
        "setZoomButtons",
        "chooseLanguage",
        "retryLanguage",
      ] as const) {
        Reflect.set(element, name, undefined);
      }

      option("theme", "dark").click();
      option("units", "imperial").click();
      option("projection", "globe").click();
      option("language", "af").click();
      zoomSwitch().click();
      screen.getByRole("button", { name: "Try again" }).click();

      expect(element.isConnected).toBe(true);
    });

    it("hands each group the page's reading direction, which its arrow keys follow", async () => {
      const { element } = await mountSettings({ direction: "rtl" });

      for (const group of ["theme", "units", "projection"]) {
        expect(screen.getByTestId(`${group}-option`)).toHaveAttribute(
          "dir",
          "rtl",
        );
      }

      element.direction = "ltr";
      await element.updateComplete;

      expect(screen.getByTestId("theme-option")).toHaveAttribute("dir", "ltr");
    });
  });

  describe("the Language field", () => {
    it("is left out when the host offers no choice of language", async () => {
      await mountSettings();

      expect(screen.queryByRole("radiogroup", { name: "Language" })).toBeNull();
    });

    it("is a radio group of Automatic and each language, each named in its own language", async () => {
      await mountSettings({ options: { offered: TWO } });

      const group = screen.getByRole("radiogroup", { name: "Language" });
      expect(
        within(group)
          .getAllByRole("radio")
          .map((radio) => radio.textContent),
      ).toEqual(["Automatic", "English", "Afrikaans"]);
      expect(option("language", "en-GB")).toHaveAttribute("lang", "en-GB");
      expect(option("language", "af")).toHaveAttribute("lang", "af");
      expect(option("language", "auto")).not.toHaveAttribute("lang");
      expect(screen.getByTestId("language-option")).toBe(group);
    });

    it("shows the selected language the parent hands it", async () => {
      const { element } = await mountSettings({
        options: { offered: TWO },
        selectedLanguage: "af",
      });

      expect(option("language", "af")).toHaveAttribute("aria-checked", "true");

      element.selectedLanguage = "auto";
      await element.updateComplete;

      expect(option("language", "auto")).toHaveAttribute(
        "aria-checked",
        "true",
      );
    });

    it("tells the parent which item was picked, Automatic as its own value", async () => {
      const reports = await mountSettings({
        options: { offered: TWO },
        selectedLanguage: "af",
      });

      option("language", "auto").click();
      option("language", "en-GB").click();

      expect(reports.chooseLanguage.mock.calls).toEqual([["auto"], ["en-GB"]]);
      expect(reports.setTheme).not.toHaveBeenCalled();
    });

    it("shows no status while nothing has failed", async () => {
      await mountSettings({ options: { offered: TWO } });

      expect(screen.queryByTestId("language-status")).toBeNull();
      expect(screen.queryByRole("button", { name: "Try again" })).toBeNull();
    });
  });

  describe("a failed language load", () => {
    const withFailure = (extra: Properties = {}) =>
      mountSettings({
        options: { offered: TWO },
        selectedLanguage: "en-GB",
        languageFailure: FAILED,
        ...extra,
      });

    it("says what failed, with a Try again button after it", async () => {
      await withFailure();

      const status = screen.getByTestId("language-status");
      expect(status).toHaveTextContent("Afrikaans could not be loaded.");
      // One text with no space between the words and the button, as it was
      // before the section was an element.
      expect(status.textContent).toBe(
        "Afrikaans could not be loaded.Try again",
      );
      expect(within(status).getByRole("button", { name: "Try again" })).toBe(
        screen.getByTestId("language-retry"),
      );
    });

    it("draws its warning icon hidden from assistive technology", async () => {
      await withFailure();

      const icons = screen
        .getByTestId("language-status")
        .querySelectorAll("svg");
      expect(icons).toHaveLength(2);
      for (const icon of icons) {
        expect(icon).toHaveAttribute("aria-hidden", "true");
      }
    });

    it("is not a live region itself, so nothing is read twice", async () => {
      await withFailure();

      const status = screen.getByTestId("language-status");
      expect(status).not.toHaveAttribute("role");
      expect(status).not.toHaveAttribute("aria-live");
    });

    it("shows the language on screen as selected, as the parent hands it", async () => {
      await withFailure();

      expect(option("language", "en-GB")).toHaveAttribute(
        "aria-checked",
        "true",
      );
      expect(option("language", "af")).toHaveAttribute("aria-checked", "false");
    });

    it("asks the parent to retry when Try again is pressed, once for each press", async () => {
      const { retryLanguage, chooseLanguage } = await withFailure();

      screen.getByTestId("language-retry").click();
      screen.getByTestId("language-retry").click();

      expect(retryLanguage).toHaveBeenCalledTimes(2);
      expect(chooseLanguage).not.toHaveBeenCalled();
    });

    it("marks the button busy while the retry is under way, and a press then asks for nothing", async () => {
      const { element, retryLanguage } = await withFailure();
      element.languageFailure = { ...FAILED, retrying: true };
      await element.updateComplete;

      const retry = screen.getByTestId("language-retry");
      retry.click();

      expect(retry).toHaveAttribute("aria-busy", "true");
      expect(retryLanguage).not.toHaveBeenCalled();
    });

    it("keeps the same button, and its focus, from idle to busy and back", async () => {
      const { element } = await withFailure();
      const retry = screen.getByTestId("language-retry");
      retry.focus();

      element.languageFailure = { ...FAILED, retrying: true };
      await element.updateComplete;
      expect(screen.getByTestId("language-retry")).toBe(retry);
      expect(retry).toHaveFocus();

      element.languageFailure = FAILED;
      await element.updateComplete;
      expect(screen.getByTestId("language-retry")).toBe(retry);
      expect(retry).toHaveFocus();
      expect(retry).not.toHaveAttribute("aria-busy");
    });

    it("takes the status away when the failure goes", async () => {
      const { element } = await withFailure();

      element.languageFailure = undefined;
      await element.updateComplete;

      expect(screen.queryByTestId("language-status")).toBeNull();
    });

    it("moves focus to the selected language when Try again had focus and the load succeeds", async () => {
      const { element } = await withFailure();
      screen.getByTestId("language-retry").focus();

      element.languageFailure = undefined;
      element.selectedLanguage = "af";
      await element.updateComplete;

      expect(option("language", "af")).toHaveFocus();
    });

    it("moves focus on when the browser blurs Try again as the status is taken off the page, while it is still on it", async () => {
      const { element } = await withFailure();
      screen.getByTestId("language-retry").focus();
      const remove = Element.prototype.remove;
      vi.spyOn(Element.prototype, "remove").mockImplementation(function (
        this: Element,
      ) {
        if (this.getAttribute("data-testid") === "language-status") {
          this.querySelector("button")?.dispatchEvent(
            new FocusEvent("focusout", { bubbles: true }),
          );
        }
        remove.call(this);
      });

      element.languageFailure = undefined;
      element.selectedLanguage = "af";
      await element.updateComplete;

      expect(option("language", "af")).toHaveFocus();
    });

    it("leaves focus alone when the person had moved on before the language loaded", async () => {
      const { element } = await withFailure();
      screen.getByTestId("language-retry").focus();
      option("theme", "light").focus();

      element.languageFailure = undefined;
      element.selectedLanguage = "af";
      await element.updateComplete;

      expect(option("theme", "light")).toHaveFocus();
    });

    it("leaves focus alone when the person took it off Try again and left it nowhere", async () => {
      const { element } = await withFailure();
      const retry = screen.getByTestId("language-retry");
      retry.focus();
      retry.blur();

      element.languageFailure = undefined;
      element.selectedLanguage = "af";
      await element.updateComplete;

      expect(option("language", "af")).not.toHaveFocus();
      expect(document.activeElement).toBe(document.body);
    });

    it("leaves focus alone when Try again never had it", async () => {
      const { element } = await withFailure();

      element.languageFailure = undefined;
      element.selectedLanguage = "af";
      await element.updateComplete;

      expect(option("language", "af")).not.toHaveFocus();
      expect(document.activeElement).toBe(document.body);
    });

    it("does not hand focus on when the failure goes in an element that is gone from the page", async () => {
      const { element } = await withFailure();
      screen.getByTestId("language-retry").focus();

      element.remove();
      element.languageFailure = undefined;
      await element.updateComplete;

      expect(document.activeElement).toBe(document.body);
    });
  });

  describe("the zoom buttons switch", () => {
    it("is a switch named by its label, with the explanation as its description", async () => {
      await mountSettings();

      expect(zoomSwitch()).toBe(screen.getByTestId("zoom-buttons-switch"));
      expect(zoomSwitch()).toHaveAccessibleDescription(
        "On by default with a mouse, off on touch screens.",
      );
      expect(screen.getByTestId("zoom-buttons-switch-row")).toBeInTheDocument();
    });

    it("shows what the parent says, and follows it", async () => {
      const { element } = await mountSettings({ zoomButtons: false });
      expect(zoomSwitch()).not.toBeChecked();

      element.zoomButtons = true;
      await element.updateComplete;

      expect(zoomSwitch()).toBeChecked();
      expect(zoomSwitch()).toHaveAttribute("data-state", "checked");
    });

    it("tells the parent the state the person asked for, on a click and on its label", async () => {
      const { setZoomButtons } = await mountSettings({ zoomButtons: false });

      zoomSwitch().click();
      screen.getByText("Show zoom buttons").click();

      expect(setZoomButtons.mock.calls).toEqual([[true], [false]]);
    });

    it("goes back to what the parent kept when the parent declines", async () => {
      await mountSettings({ zoomButtons: true });

      zoomSwitch().click();
      await vi.waitFor(() =>
        expect(zoomSwitch()).toHaveAttribute("data-state", "checked"),
      );

      expect(zoomSwitch()).toBeChecked();
    });

    it("has an id of its own, made from the heading's, so two sections never share one", async () => {
      const { element } = await mountSettings();

      expect(zoomSwitch().id).toBe(`${element.headingId}-zoom-buttons`);
    });
  });

  describe("the not-saved note", () => {
    it("is absent when settings are remembered", async () => {
      await mountSettings();

      expect(screen.queryByTestId("settings-not-saved")).toBeNull();
    });

    it("is visible text with a hidden icon, and not a live region, when storage is blocked", async () => {
      await mountSettings({ options: { persistent: false } });

      const note = screen.getByTestId("settings-not-saved");
      expect(note).toHaveTextContent(
        "Changes will not be remembered on this device.",
      );
      expect(note.tagName).toBe("P");
      expect(note.querySelector("svg")).toHaveAttribute("aria-hidden", "true");
      expect(note.hasAttribute("aria-live")).toBe(false);
      expect(note.hasAttribute("role")).toBe(false);
    });
  });

  describe("the Privacy subsection", () => {
    it("has a heading, the statement and a link to the policy", async () => {
      await mountSettings();

      expect(screen.getByTestId("settings-privacy-note")).toHaveTextContent(
        english.t("settings.privacy.default", {}),
      );
      expect(
        screen.getByRole("link", { name: "Read the privacy policy" }),
      ).toHaveAttribute("href", "/privacy");
    });

    it("says the host's own note", async () => {
      await mountSettings({ options: { privacyNote: "Host note." } });

      expect(screen.getByTestId("settings-privacy-note")).toHaveTextContent(
        "Host note.",
      );
    });

    it("draws an empty statement under the heading when the host says nothing but links the policy", async () => {
      await mountSettings({ options: { privacyNote: null } });

      expect(screen.getByTestId("settings-privacy-note")).toBeEmptyDOMElement();
      expect(
        screen.getByRole("link", { name: "Read the privacy policy" }),
      ).toBeInTheDocument();
    });

    it("draws no link without an address, and keeps the statement", async () => {
      await mountSettings({
        options: { privacyHref: "", privacyNote: "Host note." },
      });

      expect(
        screen.queryByRole("link", { name: "Read the privacy policy" }),
      ).toBeNull();
      expect(screen.getByTestId("settings-privacy-note")).toHaveTextContent(
        "Host note.",
      );
    });

    it("is left out with neither a link nor a statement", async () => {
      await mountSettings({ options: { privacyHref: "", privacyNote: null } });

      expect(screen.queryByRole("heading", { name: "Privacy" })).toBeNull();
      expect(screen.queryByTestId("settings-privacy-note")).toBeNull();
    });

    it.each([
      "javascript:alert(1)",
      "data:text/html,x",
      "//evil.example",
      "/\\evil.example",
    ])("draws no link for %s even when it is handed one", async (href) => {
      const { element } = await mountSettings();
      element.content = {
        ...element.content,
        privacy: {
          heading: "Privacy",
          statement: "Host note.",
          link: { href, label: "Read the privacy policy" },
        },
      };
      await element.updateComplete;

      expect(
        screen.queryByRole("link", { name: "Read the privacy policy" }),
      ).toBeNull();
    });

    it("draws a link for a web address", async () => {
      const { element } = await mountSettings();
      element.content = {
        ...element.content,
        privacy: {
          heading: "Privacy",
          statement: null,
          link: { href: "https://example.org/p", label: "Policy" },
        },
      };
      await element.updateComplete;

      expect(screen.getByRole("link", { name: "Policy" })).toHaveAttribute(
        "href",
        "https://example.org/p",
      );
    });
  });

  describe("the elements inside it", () => {
    it("draws every control with this copy's own elements, by the names it defined them under", async () => {
      const { element } = await mountSettings({ options: { offered: TWO } });

      const groups = element.querySelectorAll(tags.segmented);
      expect(groups).toHaveLength(4);
      expect(element.querySelectorAll(tags.switch)).toHaveLength(1);
    });

    it("keeps the same controls when it draws again, so focus inside one is not lost", async () => {
      const { element } = await mountSettings();
      const radio = option("theme", "dark");
      radio.focus();

      element.theme = "light";
      element.units = "imperial";
      await element.updateComplete;

      expect(option("theme", "dark")).toBe(radio);
      expect(radio).toHaveFocus();
    });

    it("is drawn through, including its controls, when it says it has updated", async () => {
      const { element } = await mountSettings();

      element.theme = "dark";
      await element.updateComplete;

      expect(option("theme", "dark")).toHaveAttribute("aria-checked", "true");
    });

    it("says it has updated only when the controls it draws have", async () => {
      const { element } = await mountSettings();
      const control = element.querySelector(tags.segmented);
      let release: (done: boolean) => void = () => undefined;
      const gate = new Promise<boolean>((resolve) => {
        release = resolve;
      });
      Reflect.set(control as Element, "getUpdateComplete", () => gate);
      let complete = false;
      void element.updateComplete.then(() => {
        complete = true;
      });

      await new Promise((resolve) => setTimeout(resolve, 0));
      expect(complete).toBe(false);

      release(true);
      await element.updateComplete;
      expect(complete).toBe(true);
    });

    it("waits for the Language control when the field appears after the first draw", async () => {
      const { element } = await mountSettings();
      const prototype = customElements.get(tags.segmented)?.prototype as {
        getUpdateComplete: () => Promise<boolean>;
      };
      const original = prototype.getUpdateComplete;
      let release: (done: boolean) => void = () => undefined;
      const gate = new Promise<boolean>((resolve) => {
        release = resolve;
      });
      vi.spyOn(prototype, "getUpdateComplete").mockImplementation(function (
        this: Element,
      ) {
        return this.getAttribute("data-testid") === "language-option"
          ? gate
          : original.call(this);
      });

      element.content = settingsContent(english, {
        ...DEFAULTS,
        offered: TWO,
      });
      let complete = false;
      void element.updateComplete.then(() => {
        complete = true;
      });
      await new Promise((resolve) => setTimeout(resolve, 0));
      expect(screen.getByTestId("language-option")).toBeInTheDocument();
      expect(complete).toBe(false);

      release(true);
      await element.updateComplete;
      expect(complete).toBe(true);
    });

    it("does not wait for a control it is not drawing, so it still completes without a Language field", async () => {
      const { element } = await mountSettings();

      expect(element.querySelector(tags.segmented)).not.toBeNull();
      await expect(element.updateComplete).resolves.toBe(true);
    });

    it("draws the same words from the content, so it holds no copy of its own", async () => {
      const { element } = await mountSettings();
      element.content = settingsContent(
        new FakeMessageCatalogue({
          overrides: {
            "settings.title": "Instellings",
            "settings.theme.dark": "Donker",
            "settings.zoomButtons.label": "Wys zoemknoppies",
            "settings.privacy.heading": "Privaatheid",
          },
        }),
        DEFAULTS,
      );
      await element.updateComplete;

      expect(
        screen.getByRole("region", { name: "Instellings" }),
      ).toBeInTheDocument();
      expect(option("theme", "dark")).toHaveTextContent("Donker");
      expect(
        screen.getByRole("switch", { name: "Wys zoemknoppies" }),
      ).toBeInTheDocument();
      expect(
        screen.getByRole("heading", { name: "Privaatheid" }),
      ).toBeInTheDocument();
    });
  });
});
