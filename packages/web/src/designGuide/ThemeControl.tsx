// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import type { ThemeChoice } from "@mapcairn/core";
import { useSyncExternalStore } from "react";
import { useHostServices } from "../host/HostProvider";
import * as styles from "./DesignGuide.css";

const THEME_OPTIONS: readonly { value: ThemeChoice; label: string }[] = [
  { value: "system", label: "System" },
  { value: "light", label: "Light" },
  { value: "dark", label: "Dark" },
];

/** The name of the radio group, which the browser tests find the control by. */
const THEME_CONTROL_LABEL = "Theme";

/**
 * The page theme as a group of radio buttons. A choice is stored through the
 * settings service, as the map's Settings stores it, and the map element on
 * the page applies it to the document once the map has loaded (the pre-paint
 * script covers the first paint), so the guide and the element can never
 * disagree. Render it only in the browser (see `ClientOnly`): the stored
 * choice is not known on the server.
 */
export function ThemeControl() {
  const { settings } = useHostServices();
  const choice = useSyncExternalStore(
    (listener) => settings.subscribe(listener),
    () => settings.get().theme,
    () => settings.get().theme,
  );

  return (
    <div
      role="radiogroup"
      aria-label={THEME_CONTROL_LABEL}
      className={styles.themeOptions}
      data-testid="design-theme"
    >
      {THEME_OPTIONS.map((option) => (
        <label key={option.value} className={styles.themeOption}>
          <input
            type="radio"
            name="design-theme"
            className={styles.themeRadio}
            value={option.value}
            checked={choice === option.value}
            onChange={() => settings.set({ theme: option.value })}
          />
          {option.label}
        </label>
      ))}
    </div>
  );
}
