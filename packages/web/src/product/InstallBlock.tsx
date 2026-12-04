/** @jsxImportSource hono/jsx */
// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import { visuallyHidden } from "../parts/VisuallyHidden/VisuallyHidden.css";
import { CopyCodeButton } from "./CopyCodeButton";
import * as styles from "./ProductPage.css";
import {
  copyMessages,
  type InstallOption,
  installCommandLabel,
  installCopyLabel,
} from "./productContent";

/** The name of the radio group. The page has one install block, so the name is fixed. */
const RADIO_GROUP = "package-manager";

/** Props for {@link InstallBlock}. */
export interface InstallBlockProps {
  /** The group's accessible name. */
  readonly label: string;
  /** One command for each package manager, the first chosen. */
  readonly options: readonly InstallOption[];
}

/**
 * The install command for each package manager, as a native radio group with
 * a copy button. It needs no script: the server renders every command and the
 * first radio chosen, plain CSS shows the command of the chosen radio
 * (`:has(:checked)`), and the radios choose natively, with the arrow keys
 * following the reading direction. The copy button is the only part that needs
 * a script, so it is `hidden` until `COPY_CODE_SCRIPT` shows it, in the corner
 * of the command, which already leaves it room. The script copies the command
 * of the radio chosen at the time of the click, so a choice made before it ran
 * counts. Nothing is stored: the choice lasts until the page is left.
 */
export function InstallBlock({ label, options }: InstallBlockProps) {
  return (
    <fieldset class={styles.install} data-copy-scope="">
      <legend class={visuallyHidden}>{label}</legend>
      <div class={styles.installRow}>
        {options.map(({ manager, command: text }, index) => (
          <div key={manager} class={styles.installOption} data-copy-option="">
            <label class={styles.installChoice}>
              <span class={styles.installName}>{manager}</span>
              <input
                type="radio"
                class={styles.installRadio}
                name={RADIO_GROUP}
                value={manager}
                checked={index === 0}
              />
            </label>
            {/* biome-ignore lint/a11y/useSemanticElements: a pre keeps the code's whitespace; a section would not */}
            <pre
              class={styles.installCommand}
              // A scrollable region must take focus to be scrolled from the keyboard.
              tabindex={0}
              role="region"
              aria-label={installCommandLabel(manager)}
              data-copy={copyMessages(installCopyLabel(manager))}
            >
              <code>{text}</code>
            </pre>
          </div>
        ))}
        <div class={styles.installCopy} data-testid="install-copy">
          <CopyCodeButton />
        </div>
      </div>
    </fieldset>
  );
}
