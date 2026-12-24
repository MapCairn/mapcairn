// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import {
  html,
  nothing,
  type PropertyDeclarations,
  type PropertyValues,
  type TemplateResult,
} from "lit";
import { repeat } from "lit/directives/repeat.js";
import { html as staticHtml } from "lit/static-html.js";
import {
  CARET_DOWN_ICON,
  CARET_UP_ICON,
  CROSSHAIR_ICON,
  MAP_PIN_ICON,
  X_ICON,
} from "../../lit/icons.generated";
import { MovedFocus } from "../../lit/movedFocus";
import { defineUnderFreeName } from "../../lit/PrivateElement";
import { SectionElement } from "../../panels/Section/SectionElement";
import { headingTag } from "../../panels/Section/sectionTemplate";
import { buttonTemplate } from "../../ui/Button/buttonTemplate";
import { iconButtonTemplate } from "../../ui/IconButton/iconButtonTemplate";
import { isolateTemplate } from "../../ui/Isolate/isolateTemplate";
import { visuallyHidden } from "../../ui/VisuallyHidden/VisuallyHidden.css";
import {
  actions,
  badge,
  group,
  groupHeading,
  hint,
  stopActions,
  stopList,
  stopName,
  stopRow,
} from "./Directions.css";
import type { StopRowContent, StopsContent } from "./directionsContent";

/**
 * The Stops group of the Directions panel, drawn as a private element: a
 * `section` named by its heading, the list of stops (each row has Move up,
 * Move down and Remove), and the buttons that add a stop at the map center or
 * from the dropped pin.
 *
 * It holds no copy and keeps no stops: its parent hands it the words and rows
 * (`stopsContent`) and is told by the callback properties what a person did.
 * Each row is keyed by its stop's id, so a row that moves keeps its nodes,
 * and the button that was pressed keeps the focus. A button that cannot be used (the first stop's Move up, the last stop's Move
 * down, an adding button while the list is full) is `aria-disabled` and stays
 * focusable, and a press does nothing. The heading can take script focus,
 * which the parent gives it when a Remove takes the focused button away. It is
 * the same node while the level and the id stay the same; a new level draws
 * a new tag.
 */
export class DirectionsStopsElement extends SectionElement {
  static override properties: PropertyDeclarations = {
    ...SectionElement.properties,
    content: { attribute: false },
  };

  /** The words, rows and adding buttons of the group. */
  declare content: StopsContent;

  /** Called by the button that adds a stop at the map center. */
  addAtCenter: (() => void) | undefined = undefined;
  /** Called by the button that adds the dropped pin. */
  addPin: (() => void) | undefined = undefined;
  /** Called by a row's Move up (`-1`) and Move down (`1`) with the stop's id. */
  moveStop: ((id: string, by: -1 | 1) => void) | undefined = undefined;
  /** Called by a row's Remove with the stop's id. */
  removeStop: ((id: string) => void) | undefined = undefined;

  readonly #focus = new MovedFocus();

  constructor() {
    super();
    this.content = {
      heading: "",
      hint: "",
      rows: [],
      addAtCenter: "",
      addPin: null,
      full: false,
      fullHint: null,
    };
  }

  /** The draw is what tells a browser's blur of a moved node from a person moving on. */
  protected override update(changed: PropertyValues): void {
    this.#focus.during(() => super.update(changed));
  }

  protected override updated(): void {
    this.#focus.settle(this);
  }

  protected override render(): unknown {
    const { content } = this;
    const tag = headingTag(this.headingLevel);
    return html`<section class=${group} aria-labelledby=${this.headingId}>
      ${staticHtml`<${tag} id=${this.headingId} tabindex="-1" class=${groupHeading}>${content.heading}</${tag}>`}
      <p class=${hint}>${content.hint}</p>
      ${
        content.rows.length === 0
          ? nothing
          : html`<ol class=${stopList} data-testid="directions-stops" @focusin=${this.#focus.gained} @focusout=${this.#focus.lost}>
              ${repeat(
                content.rows,
                ({ id }) => id,
                (item) => this.#row(item),
              )}
            </ol>`
      }
      <div class=${actions}>
        ${buttonTemplate({
          variant: "secondary",
          icon: CROSSHAIR_ICON,
          label: content.addAtCenter,
          disabled: content.full,
          testId: "directions-add-center",
          onClick: () => this.addAtCenter?.(),
        })}
        ${
          content.addPin === null
            ? nothing
            : buttonTemplate({
                variant: "secondary",
                icon: MAP_PIN_ICON,
                label: content.addPin,
                disabled: content.full,
                testId: "directions-add-pin",
                onClick: () => this.addPin?.(),
              })
        }
      </div>
      ${content.fullHint === null ? nothing : html`<p class=${hint}>${content.fullHint}</p>`}
    </section>`;
  }

  /**
   * One stop. The parts are written with no space between them, so the row's
   * text reads as one: the letter, the prefix and the name run together, and
   * the buttons add none.
   */
  #row(item: StopRowContent): TemplateResult {
    const name = isolateTemplate(item.name.text, { figure: item.name.figure });
    const moveUp = iconButtonTemplate({
      label: item.moveUp.label,
      icon: CARET_UP_ICON,
      size: "compact",
      disabled: item.moveUp.disabled,
      onClick: () => this.moveStop?.(item.id, -1),
    });
    const moveDown = iconButtonTemplate({
      label: item.moveDown.label,
      icon: CARET_DOWN_ICON,
      size: "compact",
      disabled: item.moveDown.disabled,
      onClick: () => this.moveStop?.(item.id, 1),
    });
    const remove = iconButtonTemplate({
      label: item.remove.label,
      icon: X_ICON,
      size: "compact",
      testId: "directions-remove",
      onClick: () => this.removeStop?.(item.id),
    });
    return html`<li class=${stopRow} data-testid="directions-stop-row"><span class=${badge} aria-hidden="true">${item.letter}</span><span class=${stopName}><span class=${visuallyHidden}>${item.prefix} </span>${name}</span><span class=${stopActions}>${moveUp}${moveDown}${remove}</span></li>`;
  }
}

let tag: string | undefined;

/** Defines the element once for this copy of the package, and names it. */
export function defineDirectionsStops(): string {
  tag ??= defineUnderFreeName("directions-stops", DirectionsStopsElement);
  return tag;
}
