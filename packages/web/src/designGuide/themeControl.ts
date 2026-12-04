// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import type { SettingsStore, ThemeChoice } from "@mapcairn/core";
import * as styles from "./DesignGuide.css";

const THEME_OPTIONS: readonly { value: ThemeChoice; label: string }[] = [
  { value: "system", label: "System" },
  { value: "light", label: "Light" },
  { value: "dark", label: "Dark" },
];

/** The name of the radio group, which the browser tests find the control by. */
const THEME_CONTROL_LABEL = "Theme";

/** One option: a radio button in a label, which `settings` stores when it is chosen. */
function themeOption(
  doc: Document,
  settings: SettingsStore,
  option: (typeof THEME_OPTIONS)[number],
): HTMLLabelElement {
  const label = doc.createElement("label");
  label.className = styles.themeOption;
  const input = doc.createElement("input");
  input.type = "radio";
  input.name = "design-theme";
  input.className = styles.themeRadio;
  input.value = option.value;
  input.addEventListener("change", () => settings.set({ theme: option.value }));
  label.append(input, option.label);
  return label;
}

/**
 * The page theme as a group of radio buttons, put in `slot` in place of its
 * loading text. A choice is stored through the settings service, as the map's
 * Settings stores it, and the map element on the page applies it to the
 * document once the map has loaded (the pre-paint script covers the first
 * paint), so the guide and the element can never disagree. It is made in the
 * browser, because the stored choice is not known on the server.
 */
export function mountThemeControl(
  slot: Element,
  settings: SettingsStore,
): void {
  const doc = slot.ownerDocument;
  const group = doc.createElement("div");
  group.setAttribute("role", "radiogroup");
  group.setAttribute("aria-label", THEME_CONTROL_LABEL);
  group.className = styles.themeOptions;
  group.dataset.testid = "design-theme";
  group.append(
    ...THEME_OPTIONS.map((option) => themeOption(doc, settings, option)),
  );
  const showChoice = (): void => {
    const choice = settings.get().theme;
    for (const input of group.querySelectorAll("input")) {
      input.checked = input.value === choice;
    }
  };
  showChoice();
  settings.subscribe(showChoice);
  slot.replaceChildren(group);
}
