// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { FakeMessageCatalogue, type LanguageOption } from "@mapcairn/core";
import { screen, within } from "@testing-library/dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import { mountElement, unmountElements } from "../../elementTestUtils";
import { definePrivateElements } from "../../lit/elements";
import {
  nativeSelect,
  nativeSelectField,
} from "../../ui/NativeInput/NativeInput.css";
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
  automatic: "en-GB",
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
  readonly zoomButtons?: boolean;
  readonly selectedLanguage?: string;
  readonly languageFailure?: { text: string; retrying: boolean };
  readonly direction?: "ltr" | "rtl";
}

interface Reports {
  readonly setTheme: ReturnType<typeof vi.fn>;
  readonly setUnits: ReturnType<typeof vi.fn>;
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
  element.zoomButtons = properties.zoomButtons ?? true;
  element.selectedLanguage = properties.selectedLanguage ?? "auto";
  element.languageFailure = properties.languageFailure;
  element.direction = properties.direction ?? "ltr";
  const reports: Reports = {
    setTheme: vi.fn(),
    setUnits: vi.fn(),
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
const languageSelect = () =>
  screen.getByRole("combobox", { name: "Language" }) as HTMLSelectElement;
const languageOption = (value: string) =>
  within(languageSelect())
    .getAllByRole("option")
    .find((item) => (item as HTMLOptionElement).value === value) as HTMLElement;
/** What a person does: picks another item, which the browser reports as a change. */
function pickLanguage(value: string): void {
  const select = languageSelect();
  select.value = value;
  select.dispatchEvent(new Event("change", { bubbles: true }));
}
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
      ).toEqual(["Theme", "Units"]);
    });

    it("shows the Language label to assistive technology too, because it names the select", async () => {
      await mountSettings({ options: { offered: TWO } });
      const region = screen.getByTestId("sheet-section-settings");

      expect(
        [...region.querySelectorAll('p[aria-hidden="true"]')].map(
          (item) => item.textContent,
        ),
      ).toEqual(["Theme", "Units"]);
      expect(region.querySelector("label")).toHaveTextContent("Language");
    });

    it("draws the fields in order: language, theme, units, zoom buttons, and no map shape", async () => {
      await mountSettings({ options: { offered: TWO } });

      const names = [
        ...screen
          .getByTestId("sheet-section-settings")
          .querySelectorAll("select, [role='radiogroup'], [role='switch']"),
      ].map((control) =>
        control.tagName === "SELECT"
          ? "Language"
          : (control.getAttribute("aria-label") ?? control.id),
      );
      expect(names.slice(0, 3)).toEqual(["Language", "Theme", "Units"]);
      expect(names).not.toContain("Map shape");
      expect(
        screen
          .getByTestId("sheet-section-settings")
          .querySelectorAll("[role='switch']"),
      ).toHaveLength(1);
    });
  });

  describe("theme and units", () => {
    it.each([
      ["Theme", ["System", "Light", "Dark"]],
      ["Units", ["Metric", "Imperial"]],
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
      ]) {
        expect(screen.getByTestId(id)).toBeInTheDocument();
      }
      expect(screen.getByTestId("theme-option")).toBe(
        screen.getByRole("radiogroup", { name: "Theme" }),
      );
      expect(screen.getByTestId("units-option")).toBe(
        screen.getByRole("radiogroup", { name: "Units" }),
      );
    });

    it("shows what the parent says is chosen, and follows it", async () => {
      const { element } = await mountSettings({
        theme: "dark",
        units: "imperial",
      });
      const checked = (group: string, value: string) =>
        option(group, value).getAttribute("aria-checked");

      expect(checked("theme", "dark")).toBe("true");
      expect(checked("theme", "system")).toBe("false");
      expect(checked("units", "imperial")).toBe("true");

      element.theme = "light";
      element.units = "metric";
      await element.updateComplete;

      expect(checked("theme", "light")).toBe("true");
      expect(checked("units", "metric")).toBe("true");
    });

    it("tells the parent which theme was picked, and nothing else", async () => {
      const reports = await mountSettings();

      option("theme", "dark").click();

      expect(reports.setTheme).toHaveBeenCalledExactlyOnceWith("dark");
      expect(reports.setUnits).not.toHaveBeenCalled();
      expect(reports.setZoomButtons).not.toHaveBeenCalled();
      expect(reports.chooseLanguage).not.toHaveBeenCalled();
    });

    it("tells the parent which units were picked, and nothing else", async () => {
      const reports = await mountSettings();

      option("units", "imperial").click();

      expect(reports.setUnits).toHaveBeenCalledExactlyOnceWith("imperial");
      expect(reports.setTheme).not.toHaveBeenCalled();
    });

    it("says nothing when the chosen item is picked again", async () => {
      const reports = await mountSettings();

      option("theme", "system").click();
      option("units", "metric").click();

      expect(reports.setTheme).not.toHaveBeenCalled();
      expect(reports.setUnits).not.toHaveBeenCalled();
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
        "setZoomButtons",
        "chooseLanguage",
        "retryLanguage",
      ] as const) {
        Reflect.set(element, name, undefined);
      }

      option("theme", "dark").click();
      option("units", "imperial").click();
      pickLanguage("af");
      zoomSwitch().click();
      screen.getByRole("button", { name: "Try again" }).click();

      expect(element.isConnected).toBe(true);
    });

    it("hands each group the page's reading direction, which its arrow keys follow", async () => {
      const { element } = await mountSettings({ direction: "rtl" });

      for (const group of ["theme", "units"]) {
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

      expect(screen.queryByRole("combobox", { name: "Language" })).toBeNull();
    });

    it("is a native select named by its visible label, with Automatic and each language in the host's order", async () => {
      await mountSettings({ options: { offered: TWO } });

      const select = languageSelect();
      expect(select.tagName).toBe("SELECT");
      expect(select.multiple).toBe(false);
      expect(select).toBe(screen.getByTestId("language-select"));
      expect(
        within(select)
          .getAllByRole("option")
          .map((item) => item.textContent),
      ).toEqual(["English (automatic)", "English", "Afrikaans"]);
    });

    it("is drawn like the other inputs: the shared select style, with its own caret inset from the edge", async () => {
      await mountSettings({ options: { offered: TWO } });

      const select = languageSelect();
      expect(select.className).toBe(nativeSelect);
      const wrap = select.parentElement;
      expect(wrap?.className).toBe(nativeSelectField);
      expect(wrap?.querySelector("svg[aria-hidden='true']")).not.toBeNull();
    });

    it("names each language in its own language, with its own lang and direction on the option", async () => {
      await mountSettings({
        options: {
          offered: [...TWO, { tag: "ar", label: "العربية", direction: "rtl" }],
        },
      });

      expect(languageOption("en-GB")).toHaveAttribute("lang", "en-GB");
      expect(languageOption("af")).toHaveAttribute("lang", "af");
      expect(languageOption("ar")).toHaveAttribute("lang", "ar");
      expect(languageOption("ar")).toHaveAttribute("dir", "rtl");
      expect(languageOption("auto")).not.toHaveAttribute("lang");
    });

    it("shows the selected language the parent hands it, and follows it", async () => {
      const { element } = await mountSettings({
        options: { offered: TWO },
        selectedLanguage: "af",
      });

      expect(languageSelect().value).toBe("af");

      element.selectedLanguage = "auto";
      await element.updateComplete;

      expect(languageSelect().value).toBe("auto");
    });

    it("tells the parent which item was picked, Automatic as its own value", async () => {
      const reports = await mountSettings({
        options: { offered: TWO },
        selectedLanguage: "af",
      });

      pickLanguage("auto");
      pickLanguage("en-GB");

      expect(reports.chooseLanguage.mock.calls).toEqual([["auto"], ["en-GB"]]);
      expect(reports.setTheme).not.toHaveBeenCalled();
    });

    it("goes back to the language the parent shows when the parent keeps it", async () => {
      const { element } = await mountSettings({
        options: { offered: TWO },
        selectedLanguage: "en-GB",
      });

      pickLanguage("af");
      await element.updateComplete;

      expect(languageSelect().value).toBe("en-GB");
    });

    it("has a language glyph, hidden from assistive technology, in its label", async () => {
      await mountSettings({ options: { offered: TWO } });

      const label = screen
        .getByTestId("sheet-section-settings")
        .querySelector("label");
      expect(label?.querySelector("svg")).toHaveAttribute(
        "aria-hidden",
        "true",
      );
      expect(languageSelect()).toHaveAccessibleName("Language");
    });

    it("is described by the failure status while it shows, and by nothing otherwise", async () => {
      const { element } = await mountSettings({
        options: { offered: TWO },
        selectedLanguage: "en-GB",
      });
      expect(languageSelect()).not.toHaveAttribute("aria-describedby");

      element.languageFailure = FAILED;
      await element.updateComplete;

      expect(languageSelect()).toHaveAccessibleDescription(
        "Afrikaans could not be loaded. Try again",
      );
      expect(screen.getByTestId("language-status").id).toBe(
        languageSelect().getAttribute("aria-describedby"),
      );

      element.languageFailure = undefined;
      await element.updateComplete;

      expect(languageSelect()).not.toHaveAttribute("aria-describedby");
    });

    it("is not disabled while a language loads", async () => {
      await mountSettings({ options: { offered: TWO } });

      expect(languageSelect()).toBeEnabled();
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

      expect(languageSelect().value).toBe("en-GB");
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

      expect(languageSelect()).toHaveFocus();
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

      expect(languageSelect()).toHaveFocus();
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

      expect(languageSelect()).not.toHaveFocus();
      expect(document.activeElement).toBe(document.body);
    });

    it("leaves focus alone when Try again never had it", async () => {
      const { element } = await withFailure();

      element.languageFailure = undefined;
      element.selectedLanguage = "af";
      await element.updateComplete;

      expect(languageSelect()).not.toHaveFocus();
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
        "Default: on for mouse, off for touch.",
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
      expect(note).toHaveTextContent("Changes are not kept on this device.");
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
        screen.getByRole("link", { name: "Privacy policy" }),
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
        screen.getByRole("link", { name: "Privacy policy" }),
      ).toBeInTheDocument();
    });

    it("draws no link without an address, and keeps the statement", async () => {
      await mountSettings({
        options: { privacyHref: "", privacyNote: "Host note." },
      });

      expect(screen.queryByRole("link", { name: "Privacy policy" })).toBeNull();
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
          link: { href, label: "Privacy policy" },
        },
      };
      await element.updateComplete;

      expect(screen.queryByRole("link", { name: "Privacy policy" })).toBeNull();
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
      expect(groups).toHaveLength(2);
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
