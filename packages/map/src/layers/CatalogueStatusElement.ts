// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import {
  html,
  nothing,
  type PropertyDeclarations,
  type PropertyValues,
} from "lit";
import { drawIcon } from "../lit/drawIcon";
import { FocusClaim } from "../lit/focusClaim";
import {
  ARROW_CLOCKWISE_ICON,
  CIRCLE_NOTCH_ICON,
  WARNING_ICON,
} from "../lit/icons.generated";
import { defineUnderFreeName, PrivateElement } from "../lit/PrivateElement";
import { buttonTemplate } from "../ui/Button/buttonTemplate";
import { icon as iconClass, spinning } from "../ui/Icon/Icon.css";
import { CatalogueRetry, type RetryLook } from "./catalogueRetry";
import {
  type CatalogueStatusView,
  type CatalogueStatusWords,
  catalogueStatusView,
  isLoading,
  type RetryRow,
} from "./catalogueStatusView";
import type { CatalogueView } from "./catalogueView";
import * as styles from "./Layers.css";

const IDLE: RetryLook = { retrying: false, now: false };

/**
 * What the Layers section says about the catalogue, drawn as a private
 * element: loading, failed (or a failed refresh, with the last list still
 * shown) with Try again, empty, and how many definitions could not be shown.
 * It is plain text, not a live region: the layers state says each transition
 * once through the shared one, so nothing here is read twice.
 *
 * It holds no copy: `words` has every phrase. It keeps whether a retry that
 * Try again started is under way (`CatalogueRetry`), and hands focus on when
 * Try again goes because the catalogue recovered (`recovered`): only if the
 * button had focus or a retry it started has just recovered, and focus has
 * been left with nothing, so a person who moved on is left alone.
 */
export class CatalogueStatusElement extends PrivateElement {
  static override properties: PropertyDeclarations = {
    catalogue: { attribute: false },
    layerCount: { attribute: false },
    words: { attribute: false },
  };

  /** What the catalogue is doing. */
  declare catalogue: CatalogueView;
  /** How many layers it holds, to tell an empty list from a shown one. */
  declare layerCount: number;
  /** Every phrase the status may say. */
  declare words: CatalogueStatusWords;

  /** Asks the catalogue to load again, when a person presses Try again. */
  retry: (() => void) | undefined = undefined;
  /** Called when Try again has gone because the catalogue recovered and focus should be handed on. */
  recovered: (() => void) | undefined = undefined;

  readonly #retry = new CatalogueRetry();
  readonly #claim = new FocusClaim();
  #look: RetryLook = IDLE;
  #view: CatalogueStatusView | undefined;
  #wasShown = false;

  constructor() {
    super();
    this.catalogue = {
      status: "loading",
      skipped: 0,
      refresh: "idle",
      failed: false,
      awaited: false,
    };
    this.layerCount = 0;
    this.words = {
      loading: "",
      failure: "",
      empty: "",
      skipped: "",
      tryAgain: "",
    };
  }

  protected override willUpdate(): void {
    this.#look = this.#retry.observe(isLoading(this.catalogue));
    this.#view = catalogueStatusView(
      this.catalogue,
      this.layerCount,
      this.#look,
      this.words,
    );
  }

  /**
   * A browser blurs the focused button as the draw takes it off the page,
   * while it is still on it, so the draw is what tells that blur from a
   * person moving on.
   */
  protected override update(changed: PropertyValues): void {
    this.#claim.during(() => super.update(changed));
  }

  protected override updated(): void {
    const shown = this.#view?.retry != null;
    const gone = this.#wasShown && !shown;
    this.#wasShown = shown;
    if (gone && this.#claim.settle(this.#look.retrying)) {
      this.recovered?.();
    }
  }

  protected override render(): unknown {
    const view = this.#view as CatalogueStatusView;
    return html`${view.retry ? this.#retryRow(view.retry) : nothing}${view.loading === null ? nothing : this.#loading(view.loading)}${view.empty === null ? nothing : this.#line("catalogue-status", view.empty)}${view.skipped === null ? nothing : this.#skipped(view.skipped)}`;
  }

  #retryRow({ text, failed, busy, tryAgain }: RetryRow) {
    return html`<div
      class=${styles.status}
      data-testid="catalogue-status"
      @focusin=${() => this.#claim.gained()}
      @focusout=${() => this.#claim.lost()}
    >${
      failed
        ? html`<span class=${styles.statusError}>${drawIcon(WARNING_ICON, iconClass)}${text}</span>`
        : html`<span>${text}</span>`
    }${buttonTemplate({
      variant: "secondary",
      label: tryAgain,
      icon: ARROW_CLOCKWISE_ICON,
      busy,
      testId: "catalogue-retry",
      onClick: () => this.#press(),
    })}</div>`;
  }

  #loading(text: string) {
    return html`<p class=${styles.status} data-testid="catalogue-status">${drawIcon(CIRCLE_NOTCH_ICON, `${iconClass} ${spinning}`)}${text}</p>`;
  }

  #line(testId: string, text: string) {
    return html`<p class=${styles.status} data-testid=${testId}>${text}</p>`;
  }

  #skipped(text: string) {
    return html`<p class=${styles.status} data-testid="catalogue-skipped"><span class=${styles.statusWaiting}>${drawIcon(WARNING_ICON, iconClass)}${text}</span></p>`;
  }

  #press(): void {
    this.#retry.start();
    this.retry?.();
  }
}

let tag: string | undefined;

/** Defines the element once for this copy of the package, and names it. */
export function defineCatalogueStatus(): string {
  tag ??= defineUnderFreeName("catalogue-status", CatalogueStatusElement);
  return tag;
}
