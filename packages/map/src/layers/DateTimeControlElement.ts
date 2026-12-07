// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { html, nothing, type PropertyDeclarations } from "lit";
import { live } from "lit/directives/live.js";
import { defineUnderFreeName, PrivateElement } from "../lit/PrivateElement";
import { nativeInput, nativeSelect } from "../ui/NativeInput/NativeInput.css";
import { nativeSelectTemplate } from "../ui/NativeInput/nativeSelectTemplate";
import type { DateTimeContent } from "./dateTimeContent";
import { field, muted, timeField, timeInputs, timeLegend } from "./Layers.css";

/**
 * A UTC date and a time of day, drawn as a private element: a native date
 * input bounded by the first and newest days, and a native select that lists
 * only the times that exist on the shown day, with words under them that say
 * which slot is shown and which is newest, and describe both inputs. It holds
 * no copy and takes no decision: every word and choice is in `content`, and
 * what a day or a time does to the layer is the parent's, which hears of it
 * through the `changeDay` and `changeTime` callbacks.
 *
 * A day being typed is a draft: the input shows what was typed, as a person
 * types it, until the input is left, even when the parent ignores it because
 * it is not a day on offer (the years a browser passes through while one is
 * typed digit by digit). Leaving the input drops a draft that was never
 * accepted, and it shows the parent's day again. Both inputs stay controlled:
 * after a report the draw runs again, so a parent that keeps the old time
 * sees the select go back to it.
 */
export class DateTimeControlElement extends PrivateElement {
  static override properties: PropertyDeclarations = {
    content: { attribute: false },
    disabled: { attribute: false },
    controlId: { attribute: false },
    testId: { attribute: false },
    draft: { attribute: false, state: true },
  };

  /** The control's words, bounds and choices. */
  declare content: DateTimeContent;
  /** Whether the control is out of reach, which dims and disables both inputs. */
  declare disabled: boolean;
  /** An id unique on the page, which the ids of the status and the help line are made from. */
  declare controlId: string;
  /** The test id the two inputs are named from, with `-date` and `-time` added. */
  declare testId: string;
  /** The day being typed, or null when the input shows the parent's day. */
  declare private draft: string | null;
  /** Called with each day typed, valid or not; a day with none set does nothing. */
  changeDay: ((day: string) => void) | undefined = undefined;
  /** Called with the slot a person chose; a choice with none set does nothing. */
  changeTime: ((slot: string) => void) | undefined = undefined;

  constructor() {
    super();
    this.content = {
      label: "",
      dateLabel: "",
      timeLabel: "",
      min: "",
      max: "",
      day: "",
      value: "",
      slots: [],
      status: "",
      description: null,
    };
    this.disabled = false;
    this.controlId = "";
    this.testId = "";
    this.draft = null;
  }

  /**
   * Selects the shown slot after the options are drawn. A binding on the
   * select would run before its options exist, and one on each option leaves
   * the choice a person made standing when the parent keeps the old time.
   */
  protected override updated(): void {
    const select = this.querySelector("select");
    if (select !== null) {
      select.value = this.content.value;
    }
  }

  private typeDay(event: Event): void {
    const day = (event.target as HTMLInputElement).value;
    this.draft = day;
    this.changeDay?.(day);
  }

  private chooseTime(event: Event): void {
    this.changeTime?.((event.target as HTMLSelectElement).value);
    this.requestUpdate();
  }

  protected override render(): unknown {
    const { content } = this;
    const statusId = `${this.controlId}-status`;
    const descriptionId = `${this.controlId}-description`;
    const describedBy = content.description
      ? `${statusId} ${descriptionId}`
      : statusId;
    return html`<fieldset class=${timeField} ?disabled=${this.disabled}>
      <legend class=${timeLegend}>${content.label}</legend>
      <div class=${timeInputs}>
        <label class=${field}
          >${content.dateLabel}
          <input
            type="date"
            class=${nativeInput}
            min=${content.min}
            max=${content.max}
            .value=${live(this.draft ?? content.day)}
            aria-describedby=${describedBy}
            data-testid=${`${this.testId}-date`}
            @input=${this.typeDay}
            @blur=${() => {
              this.draft = null;
            }}
          />
        </label>
        <label class=${field}
          >${content.timeLabel}
          ${nativeSelectTemplate(html`<select
            class=${nativeSelect}
            aria-describedby=${describedBy}
            data-testid=${`${this.testId}-time`}
            @change=${this.chooseTime}
          >
            ${content.slots.map(
              (slot) =>
                html`<option value=${slot.value}>${slot.label}</option>`,
            )}
          </select>`)}
        </label>
      </div>
      <p id=${statusId} class=${muted}>${content.status}</p>
      ${
        content.description
          ? html`<p id=${descriptionId} class=${muted}>${content.description}</p>`
          : nothing
      }
    </fieldset>`;
  }
}

let tag: string | undefined;

/** Defines the element once for this copy of the package, and names it. */
export function defineDateTimeControl(): string {
  tag ??= defineUnderFreeName("date-time", DateTimeControlElement);
  return tag;
}
