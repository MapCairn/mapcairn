// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import type { ReadingDirection, ThemeChoice, UnitSystem } from "@mapcairn/core";
import {
  html,
  nothing,
  type PropertyDeclarations,
  type PropertyValues,
} from "lit";
import { ifDefined } from "lit/directives/if-defined.js";
import { createRef, ref } from "lit/directives/ref.js";
import { drawIcon } from "../../lit/drawIcon";
import { FocusClaim } from "../../lit/focusClaim";
import {
  ARROW_CLOCKWISE_ICON,
  INFO_ICON,
  TRANSLATE_ICON,
  WARNING_ICON,
} from "../../lit/icons.generated";
import { defineUnderFreeName } from "../../lit/PrivateElement";
import { buttonTemplate } from "../../ui/Button/buttonTemplate";
import { icon as iconClass } from "../../ui/Icon/Icon.css";
import { isHostLink } from "../../ui/linkAddress";
import { nativeSelect } from "../../ui/NativeInput/NativeInput.css";
import { nativeSelectTemplate } from "../../ui/NativeInput/nativeSelectTemplate";
import { group } from "../../ui/SegmentedControl/SegmentedControl.css";
import {
  defineSegmentedControl,
  type SegmentedControlElement,
} from "../../ui/SegmentedControl/SegmentedControlElement";
import { row } from "../../ui/Switch/Switch.css";
import {
  defineSwitch,
  type SwitchElement,
} from "../../ui/Switch/SwitchElement";
import { nextHeadingLevel } from "../Section/headingLevel";
import {
  link,
  note,
  noteIcon,
  prose,
  subsection,
} from "../Section/Section.css";
import { SectionElement } from "../Section/SectionElement";
import {
  sectionTemplate,
  subheadingTemplate,
} from "../Section/sectionTemplate";
import {
  field,
  fieldLabel,
  languageLabel,
  languageStatus,
  languageStatusError,
} from "./SettingsSection.css";
import type {
  ChoiceField,
  PrivacyContent,
  SettingsContent,
} from "./settingsContent";

/** The failure of a language load, as the Language field shows it. */
export interface LanguageFailure {
  /** The status, in the language still on screen. */
  readonly text: string;
  /** Whether a retry is under way. */
  readonly retrying: boolean;
}

/**
 * Settings, drawn as a private element: a `section` named by its heading, a
 * native select for language (first, when the host offers a choice), a
 * segmented control each for theme and units, the zoom buttons switch, a note
 * when changes will not be remembered, and the Privacy subsection. The controls are private elements of
 * this copy of the package, made by their own names and drawn by this element's
 * template, and `updateComplete` waits for them too.
 *
 * It holds no copy and decides nothing: every word of `content` is looked up by
 * its parent, which also hands it what is chosen and which language failed, and
 * is told by the callback properties what a person did. The Privacy link is
 * drawn only for an address that passes `isHostLink` here, where it is written.
 */
export class SettingsSectionElement extends SectionElement {
  static override properties: PropertyDeclarations = {
    content: { attribute: false },
    direction: { attribute: false },
    theme: { attribute: false },
    units: { attribute: false },
    zoomButtons: { attribute: false },
    selectedLanguage: { attribute: false },
    languageFailure: { attribute: false },
  };

  /** The section's words and which parts it has. */
  declare content: SettingsContent;
  /** The page's reading direction, which the controls' arrow keys follow. */
  declare direction: ReadingDirection;
  /** The chosen theme. */
  declare theme: ThemeChoice;
  /** The chosen units. */
  declare units: UnitSystem;
  /** Whether the zoom buttons are on. */
  declare zoomButtons: boolean;
  /** The language the control shows as selected: a tag, or `auto`. */
  declare selectedLanguage: string;
  /** The failed language load, or undefined when none failed. */
  declare languageFailure: LanguageFailure | undefined;

  /** Called with the theme a person picked. */
  setTheme: ((theme: ThemeChoice) => void) | undefined = undefined;
  /** Called with the units a person picked. */
  setUnits: ((units: UnitSystem) => void) | undefined = undefined;
  /** Called with the state a person asked the zoom buttons switch to. */
  setZoomButtons: ((on: boolean) => void) | undefined = undefined;
  /** Called with the language a person picked: a tag, or `auto`. */
  chooseLanguage: ((value: string) => void) | undefined = undefined;
  /** Called when a person presses Try again, unless a retry is under way. */
  retryLanguage: (() => void) | undefined = undefined;

  readonly #theme = this.#segmented("theme-option", (value) =>
    this.setTheme?.(value as ThemeChoice),
  );
  readonly #units = this.#segmented("units-option", (value) =>
    this.setUnits?.(value as UnitSystem),
  );
  readonly #languageSelect = createRef<HTMLSelectElement>();
  readonly #zoom = this.#switch();
  readonly #claim = new FocusClaim();
  #wasFailing = false;

  constructor() {
    super();
    this.content = {
      title: "",
      theme: { label: "", options: [] },
      units: { label: "", options: [] },
      language: undefined,
      zoomButtons: { label: "", description: "" },
      notSaved: undefined,
      privacy: undefined,
    };
    this.direction = "ltr";
    this.theme = "system";
    this.units = "metric";
    this.zoomButtons = false;
    this.selectedLanguage = "auto";
    this.languageFailure = undefined;
  }

  /** Resolves when this and the controls it draws have drawn. */
  protected override async getUpdateComplete(): Promise<boolean> {
    const done = await super.getUpdateComplete();
    const drawn = [this.#theme, this.#units, this.#zoom].filter(
      (control) => control.isConnected,
    );
    await Promise.all(drawn.map((control) => control.updateComplete));
    return done;
  }

  protected override willUpdate(): void {
    const { content } = this;
    this.#hand(this.#theme, content.theme, this.theme);
    this.#hand(this.#units, content.units, this.units);
    this.#zoom.label = content.zoomButtons.label;
    this.#zoom.description = content.zoomButtons.description;
    this.#zoom.checked = this.zoomButtons;
    this.#zoom.controlId = `${this.headingId}-zoom-buttons`;
  }

  /**
   * A browser blurs the focused control as the render takes it off the page,
   * while it is still on it, so the render is what tells that blur from a
   * person moving on.
   */
  protected override update(changed: PropertyValues): void {
    this.#claim.during(() => super.update(changed));
  }

  /**
   * The select shows the selected language after each draw, which is also what
   * takes a choice the parent did not keep (a language that failed to load)
   * back to the language on screen. Focus goes to it when the failure goes and
   * Try again had focus.
   */
  protected override updated(): void {
    const select = this.#languageSelect.value;
    if (select && select.value !== this.selectedLanguage) {
      select.value = this.selectedLanguage;
    }
    const failing = this.languageFailure !== undefined;
    const gone = this.#wasFailing && !failing;
    this.#wasFailing = failing;
    if (gone && this.#claim.settle(false)) {
      this.#focusSelectedLanguage();
    }
  }

  protected override render(): unknown {
    const { content } = this;
    return sectionTemplate({
      headingId: this.headingId,
      level: this.headingLevel,
      title: content.title,
      testId: "sheet-section-settings",
      content: html`${this.#languageField()}${this.#field(content.theme.label, this.#theme)}${this.#field(content.units.label, this.#units)}${this.#zoom}${this.#notSaved(content.notSaved)}${this.#privacy(content.privacy)}`,
    });
  }

  /** A segmented control of this copy of the package, reporting through `choose`. */
  #segmented(
    testId: string,
    choose: (value: string) => void,
  ): SegmentedControlElement {
    const control = document.createElement(
      defineSegmentedControl(),
    ) as SegmentedControlElement;
    control.className = group;
    control.setAttribute("data-testid", testId);
    control.itemTestId = testId;
    control.choose = choose;
    return control;
  }

  /** The zoom buttons switch of this copy of the package. */
  #switch(): SwitchElement {
    const control = document.createElement(defineSwitch()) as SwitchElement;
    control.className = row;
    control.testId = "zoom-buttons-switch";
    control.setChecked = (on) => this.setZoomButtons?.(on);
    return control;
  }

  #hand(
    control: SegmentedControlElement,
    { label, options }: ChoiceField,
    value: string,
  ): void {
    control.label = label;
    control.options = options;
    control.value = value;
    control.direction = this.direction;
  }

  /** A labelled control. The label is for sighted people: the group carries the name. */
  #field(label: string, control: SegmentedControlElement): unknown {
    return html`<div class=${field}>
      <p class=${fieldLabel} aria-hidden="true">${label}</p>${control}
    </div>`;
  }

  /**
   * A native select named by its visible label. Each option is in its own
   * language, so it carries `lang` and `dir`. The selection is read back from
   * `selectedLanguage` after each change, so a choice the parent does not keep
   * (a language that failed to load) shows the language still on screen.
   */
  #languageField(): unknown {
    const language = this.content.language;
    if (language === undefined) {
      return nothing;
    }
    const id = `${this.headingId}-language`;
    const statusId = `${id}-status`;
    return html`<div class=${field}>
      <label class=${`${fieldLabel} ${languageLabel}`} for=${id}>${drawIcon(TRANSLATE_ICON, iconClass)}${language.label}</label>
      ${nativeSelectTemplate(html`<select
        id=${id}
        class=${nativeSelect}
        aria-describedby=${ifDefined(
          this.languageFailure === undefined ? undefined : statusId,
        )}
        data-testid="language-select"
        ${ref(this.#languageSelect)}
        @change=${(event: Event) => this.#chooseLanguage(event)}
      >${language.options.map(
        (item) =>
          html`<option
            value=${item.value}
            lang=${ifDefined(item.lang)}
            dir=${ifDefined(item.dir)}
          >${item.label}</option>`,
      )}</select>`)}${this.#languageStatus(language.tryAgain, statusId)}
    </div>`;
  }

  #chooseLanguage(event: Event): void {
    this.chooseLanguage?.((event.target as HTMLSelectElement).value);
    this.requestUpdate();
  }

  #languageStatus(tryAgain: string, id: string): unknown {
    const failure = this.languageFailure;
    if (failure === undefined) {
      return nothing;
    }
    // No whitespace between the words and the button: the status reads as one
    // text.
    return html`<div
      id=${id}
      class=${languageStatus}
      data-testid="language-status"
      @focusin=${() => this.#claim.gained()}
      @focusout=${() => this.#claim.lost()}
    ><span class=${languageStatusError}>${drawIcon(WARNING_ICON, iconClass)}${failure.text}</span>${buttonTemplate(
      {
        variant: "secondary",
        label: tryAgain,
        icon: ARROW_CLOCKWISE_ICON,
        busy: failure.retrying,
        testId: "language-retry",
        onClick: () => this.retryLanguage?.(),
      },
    )}</div>`;
  }

  #notSaved(text: string | undefined): unknown {
    if (text === undefined) {
      return nothing;
    }
    return html`<p class=${note} data-testid="settings-not-saved">${drawIcon(INFO_ICON, `${iconClass} ${noteIcon}`)}${text}</p>`;
  }

  #privacy(privacy: PrivacyContent | undefined): unknown {
    if (privacy === undefined) {
      return nothing;
    }
    const address = privacy.link;
    return html`<div class=${subsection}>
      ${subheadingTemplate(nextHeadingLevel(this.headingLevel), privacy.heading)}
      <p class=${prose} data-testid="settings-privacy-note">${privacy.statement ?? nothing}</p>
      ${
        address && isHostLink(address.href)
          ? html`<p class=${prose}><a class=${link} href=${address.href}>${address.label}</a></p>`
          : nothing
      }
    </div>`;
  }

  /** Focus goes to the language select, which shows the selected language. */
  #focusSelectedLanguage(): void {
    this.#languageSelect.value?.focus();
  }
}

let tag: string | undefined;

/** Defines the element once for this copy of the package, and names it. */
export function defineSettingsSection(): string {
  tag ??= defineUnderFreeName("settings", SettingsSectionElement);
  return tag;
}
