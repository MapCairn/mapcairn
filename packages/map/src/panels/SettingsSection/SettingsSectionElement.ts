// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import type {
  MapProjection,
  ReadingDirection,
  ThemeChoice,
  UnitSystem,
} from "@mapcairn/core";
import {
  html,
  nothing,
  type PropertyDeclarations,
  type PropertyValues,
} from "lit";
import { drawIcon } from "../../lit/drawIcon";
import {
  ARROW_CLOCKWISE_ICON,
  INFO_ICON,
  WARNING_ICON,
} from "../../lit/icons.generated";
import { defineUnderFreeName, PrivateElement } from "../../lit/PrivateElement";
import { buttonTemplate } from "../../ui/Button/buttonTemplate";
import { icon as iconClass } from "../../ui/Icon/Icon.css";
import { isSitePath, isWebAddress } from "../../ui/linkAddress";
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
import { type HeadingLevel, nextHeadingLevel } from "../Section/headingLevel";
import {
  link,
  note,
  noteIcon,
  prose,
  subsection,
} from "../Section/Section.css";
import {
  sectionHeading,
  sectionTemplate,
  subheadingTemplate,
} from "../Section/sectionTemplate";
import { FocusHandoff } from "./focusHandoff";
import {
  field,
  fieldLabel,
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
 * segmented control each for theme, units, map shape and (when the host offers
 * a choice) language, the zoom buttons switch, a note when changes will not be
 * remembered, and the Privacy subsection. The controls are private elements of
 * this copy of the package, made by their own names and drawn by this element's
 * template, and `updateComplete` waits for them too.
 *
 * It holds no copy and decides nothing: every word of `content` is looked up by
 * its parent, which also hands it what is chosen and which language failed, and
 * is told by the callback properties what a person did. The Privacy link is
 * drawn only for an address that passes `isWebAddress` or `isSitePath` here,
 * where it is written.
 */
export class SettingsSectionElement extends PrivateElement {
  static override properties: PropertyDeclarations = {
    headingId: { attribute: false },
    headingLevel: { attribute: false },
    content: { attribute: false },
    direction: { attribute: false },
    theme: { attribute: false },
    units: { attribute: false },
    projection: { attribute: false },
    zoomButtons: { attribute: false },
    selectedLanguage: { attribute: false },
    languageFailure: { attribute: false },
  };

  /** The heading's id, which names the section. Unique on the page. */
  declare headingId: string;
  /** The heading level; Privacy's is one below it. */
  declare headingLevel: HeadingLevel;
  /** The section's words and which parts it has. */
  declare content: SettingsContent;
  /** The page's reading direction, which the controls' arrow keys follow. */
  declare direction: ReadingDirection;
  /** The chosen theme. */
  declare theme: ThemeChoice;
  /** The chosen units. */
  declare units: UnitSystem;
  /** The chosen map shape. */
  declare projection: MapProjection;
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
  /** Called with the map shape a person picked. */
  setProjection: ((projection: MapProjection) => void) | undefined = undefined;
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
  readonly #projection = this.#segmented("projection-option", (value) =>
    this.setProjection?.(value as MapProjection),
  );
  readonly #language = this.#segmented("language-option", (value) =>
    this.chooseLanguage?.(value),
  );
  readonly #zoom = this.#switch();
  /** Set while this element is drawing, which is when it removes what had focus. */
  #drawing = false;
  readonly #handoff = new FocusHandoff(() => {
    void this.#focusSelectedLanguage();
  });

  constructor() {
    super();
    this.headingId = "";
    this.headingLevel = 3;
    this.content = {
      title: "",
      theme: { label: "", options: [] },
      units: { label: "", options: [] },
      mapShape: { label: "", options: [] },
      language: undefined,
      zoomButtons: { label: "", description: "" },
      notSaved: undefined,
      privacy: undefined,
    };
    this.direction = "ltr";
    this.theme = "system";
    this.units = "metric";
    this.projection = "flat";
    this.zoomButtons = false;
    this.selectedLanguage = "auto";
    this.languageFailure = undefined;
  }

  /** The section's heading, which a parent may focus. Null before it is drawn. */
  get heading(): HTMLHeadingElement | null {
    return sectionHeading(this, this.headingId);
  }

  /** Resolves when this and the controls it draws have drawn. */
  protected override async getUpdateComplete(): Promise<boolean> {
    const done = await super.getUpdateComplete();
    const drawn = [
      this.#theme,
      this.#units,
      this.#projection,
      this.#language,
      this.#zoom,
    ].filter((control) => control.isConnected);
    await Promise.all(drawn.map((control) => control.updateComplete));
    return done;
  }

  protected override willUpdate(): void {
    const { content } = this;
    this.#hand(this.#theme, content.theme, this.theme);
    this.#hand(this.#units, content.units, this.units);
    this.#hand(this.#projection, content.mapShape, this.projection);
    if (content.language) {
      this.#hand(this.#language, content.language, this.selectedLanguage);
    }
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
    this.#drawing = true;
    try {
      super.update(changed);
    } finally {
      this.#drawing = false;
    }
  }

  protected override updated(): void {
    this.#handoff.update(this.languageFailure !== undefined);
  }

  protected override render(): unknown {
    const { content } = this;
    return sectionTemplate({
      headingId: this.headingId,
      level: this.headingLevel,
      title: content.title,
      testId: "sheet-section-settings",
      content: html`${this.#field(content.theme.label, this.#theme)}${this.#field(content.units.label, this.#units)}${this.#field(content.mapShape.label, this.#projection)}${this.#languageField()}${this.#zoom}${this.#notSaved(content.notSaved)}${this.#privacy(content.privacy)}`,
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

  #languageField(): unknown {
    const language = this.content.language;
    if (language === undefined) {
      return nothing;
    }
    return html`<div class=${field}>
      <p class=${fieldLabel} aria-hidden="true">${language.label}</p>${this.#language}${this.#languageStatus(language.tryAgain)}
    </div>`;
  }

  #languageStatus(tryAgain: string): unknown {
    const failure = this.languageFailure;
    if (failure === undefined) {
      return nothing;
    }
    // No whitespace between the words and the button: the status reads as one
    // text, as the React markup it replaced did.
    return html`<div
      class=${languageStatus}
      data-testid="language-status"
      @focusin=${() => this.#handoff.gainedFocus()}
      @focusout=${() => this.#handoff.lostFocus(this.#drawing)}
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
        address && (isSitePath(address.href) || isWebAddress(address.href))
          ? html`<p class=${prose}><a class=${link} href=${address.href}>${address.label}</a></p>`
          : nothing
      }
    </div>`;
  }

  /** Focus goes to the selected language once the control has drawn it. */
  async #focusSelectedLanguage(): Promise<void> {
    await this.#language.updateComplete;
    this.#language
      .querySelector<HTMLElement>('[role="radio"][aria-checked="true"]')
      ?.focus();
  }
}

let tag: string | undefined;

/** Defines the element once for this copy of the package, and names it. */
export function defineSettingsSection(): string {
  tag ??= defineUnderFreeName("settings", SettingsSectionElement);
  return tag;
}
