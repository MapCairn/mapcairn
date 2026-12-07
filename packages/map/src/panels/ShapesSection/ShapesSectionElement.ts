// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import type { WktAxisOrder } from "@mapcairn/core";
import {
  html,
  nothing,
  type PropertyDeclarations,
  type TemplateResult,
} from "lit";
import { live } from "lit/directives/live.js";
import { createRef, ref } from "lit/directives/ref.js";
import { repeat } from "lit/directives/repeat.js";
import { field } from "../../layers/Layers.css";
import { drawIcon } from "../../lit/drawIcon";
import {
  CHECK_CIRCLE_ICON,
  DOWNLOAD_SIMPLE_ICON,
  FILE_ARROW_UP_ICON,
  FILE_TEXT_ICON,
  FILE_XLS_ICON,
  LINK_ICON,
  TRASH_ICON,
  WARNING_ICON,
} from "../../lit/icons.generated";
import { defineUnderFreeName } from "../../lit/PrivateElement";
import { buttonTemplate } from "../../ui/Button/buttonTemplate";
import { icon as iconClass } from "../../ui/Icon/Icon.css";
import { listRowTemplate } from "../../ui/ListRow/listRowTemplate";
import { nativeSelect } from "../../ui/NativeInput/NativeInput.css";
import { nativeSelectTemplate } from "../../ui/NativeInput/nativeSelectTemplate";
import { type HeadingLevel, nextHeadingLevel } from "../Section/headingLevel";
import { note, noteIcon, prose, subsection } from "../Section/Section.css";
import { SectionElement } from "../Section/SectionElement";
import {
  sectionTemplate,
  subheadingTemplate,
} from "../Section/sectionTemplate";
import { actions, list } from "./ShapesSection.css";
import type { ShapeRow, ShapesContent, ShapesFeedback } from "./shapesContent";

/**
 * Shapes, drawn as a private element: a `section` named by its heading, the
 * list of drawn shapes (each row selects its shape), buttons to delete the
 * selected shape or all of them, the import part when the host can open files,
 * and the export buttons with what is stored.
 *
 * It holds no copy and decides nothing: every word of `content` and every row
 * is made by its parent, which owns the drawing, the files and the map, and is
 * told by the callback properties what a person did. One thing it does itself:
 * pressing the button that reads the file the other way round moves focus to
 * the order select first, because that button goes once the offer is taken up
 * and focus would be lost with it.
 */
export class ShapesSectionElement extends SectionElement {
  static override properties: PropertyDeclarations = {
    content: { attribute: false },
    rows: { attribute: false },
    hasSelection: { attribute: false },
    canImport: { attribute: false },
    canCopyLink: { attribute: false },
    axisOrder: { attribute: false },
    feedback: { attribute: false },
    importFeedback: { attribute: false },
    rereadAs: { attribute: false },
  };

  /** The section's words. */
  declare content: ShapesContent;
  /** The drawn shapes, in the order drawn. */
  declare rows: readonly ShapeRow[];
  /** Whether a shape is selected, which Delete selected needs. */
  declare hasSelection: boolean;
  /** Whether the host can open files, which the import part needs. */
  declare canImport: boolean;
  /** Whether the host can copy a link, which the Copy link button needs. */
  declare canCopyLink: boolean;
  /** The WKT coordinate order the next import is read in. */
  declare axisOrder: WktAxisOrder;
  /** What the last export or copy did, or null. */
  declare feedback: ShapesFeedback | null;
  /** What the last import did, or null. */
  declare importFeedback: ShapesFeedback | null;
  /** The order the offered file fits, or undefined when none is offered. */
  declare rereadAs: WktAxisOrder | undefined;

  /** Called with the id of the shape whose row was pressed. */
  select: ((shapeId: string) => void) | undefined = undefined;
  /** Called when a person presses Delete selected, unless nothing is selected. */
  deleteSelected: (() => void) | undefined = undefined;
  /** Called when a person presses Delete all, unless nothing is drawn. */
  clear: (() => void) | undefined = undefined;
  /** Called when a person presses Import. */
  importFile: (() => void) | undefined = undefined;
  /** Called with the order a person chose in the select. */
  setAxisOrder: ((order: WktAxisOrder) => void) | undefined = undefined;
  /** Called with the order a person asked the offered file be read in. */
  reread: ((order: WktAxisOrder) => void) | undefined = undefined;
  /** Called when a person presses Download GeoJSON. */
  exportGeoJson: (() => void) | undefined = undefined;
  /** Called when a person presses Download CSV. */
  exportCsv: (() => void) | undefined = undefined;
  /** Called when a person presses Download WKT. */
  exportWkt: (() => void) | undefined = undefined;
  /** Called when a person presses Copy link. */
  copyLink: (() => void) | undefined = undefined;

  readonly #orderSelect = createRef<HTMLSelectElement>();

  constructor() {
    super();
    this.content = emptyContent();
    this.rows = [];
    this.hasSelection = false;
    this.canImport = false;
    this.canCopyLink = false;
    this.axisOrder = "lng-lat";
    this.feedback = null;
    this.importFeedback = null;
    this.rereadAs = undefined;
  }

  protected override render(): unknown {
    const { content } = this;
    const subLevel = nextHeadingLevel(this.headingLevel);
    return sectionTemplate({
      headingId: this.headingId,
      level: this.headingLevel,
      title: content.title,
      testId: "sheet-section-shapes",
      content: html`${this.#list()}
        <div class=${actions}>
          ${buttonTemplate({
            variant: "secondary",
            label: content.deleteSelected,
            icon: TRASH_ICON,
            disabled: !this.hasSelection,
            testId: "shapes-delete",
            onClick: () => this.deleteSelected?.(),
          })}${buttonTemplate({
            variant: "secondary",
            label: content.deleteAll,
            icon: TRASH_ICON,
            disabled: this.rows.length === 0,
            testId: "shapes-clear",
            onClick: () => this.clear?.(),
          })}
        </div>
        ${this.canImport ? this.#importPart(subLevel) : nothing}
        ${this.#exportPart(subLevel)}`,
    });
  }

  #list(): TemplateResult {
    const { content, rows } = this;
    if (rows.length === 0) {
      return html`<p class=${prose} data-testid="shapes-empty">${content.empty}</p>`;
    }
    return html`<ul class=${list} aria-label=${content.listLabel} data-testid="shapes-list">${repeat(
      rows,
      (row) => row.id,
      (row) =>
        listRowTemplate({
          label: row.label,
          secondary: row.secondary,
          selected: row.selected,
          testId: "shapes-row",
          onClick: () => this.select?.(row.id),
        }),
    )}</ul>`;
  }

  #importPart(level: HeadingLevel): TemplateResult {
    const { content, rereadAs } = this;
    return html`<div class=${subsection}>
      ${subheadingTemplate(level, content.importHeading)}
      <label class=${field}>
        ${content.axisOrderLabel}
        ${nativeSelectTemplate(html`<select
          class=${nativeSelect}
          data-testid="shapes-axis-order"
          .value=${live(this.axisOrder)}
          ${ref(this.#orderSelect)}
          @change=${(event: Event) => this.#chooseOrder(event)}
        >
          <option value="lng-lat">${content.axisOrders["lng-lat"]}</option>
          <option value="lat-lng">${content.axisOrders["lat-lng"]}</option>
        </select>`)}
      </label>
      <div class=${actions}>
        ${buttonTemplate({
          variant: "secondary",
          label: content.import,
          icon: FILE_ARROW_UP_ICON,
          testId: "shapes-import",
          onClick: () => this.importFile?.(),
        })}
      </div>
      ${feedbackTemplate(this.importFeedback, "shapes-import-feedback")}
      ${
        rereadAs === undefined
          ? nothing
          : html`<div class=${actions}>${buttonTemplate({
              variant: "secondary",
              label: content.rereads[rereadAs],
              testId: "shapes-import-reread",
              onClick: () => this.#rereadAs(rereadAs),
            })}</div>`
      }
    </div>`;
  }

  #exportPart(level: HeadingLevel): TemplateResult {
    const { content } = this;
    return html`<div class=${subsection}>
      ${subheadingTemplate(level, content.exportHeading)}
      <div class=${actions}>
        ${buttonTemplate({
          variant: "secondary",
          label: content.downloadGeoJson,
          icon: DOWNLOAD_SIMPLE_ICON,
          testId: "shapes-export-geojson",
          onClick: () => this.exportGeoJson?.(),
        })}${buttonTemplate({
          variant: "secondary",
          label: content.downloadCsv,
          icon: FILE_XLS_ICON,
          testId: "shapes-export-csv",
          onClick: () => this.exportCsv?.(),
        })}${buttonTemplate({
          variant: "secondary",
          label: content.downloadWkt,
          icon: FILE_TEXT_ICON,
          testId: "shapes-export-wkt",
          onClick: () => this.exportWkt?.(),
        })}${
          this.canCopyLink
            ? buttonTemplate({
                variant: "secondary",
                label: content.copyLink,
                icon: LINK_ICON,
                testId: "shapes-copy-link",
                onClick: () => this.copyLink?.(),
              })
            : nothing
        }
      </div>
      ${feedbackTemplate(this.feedback, "shapes-feedback")}
      <p class=${prose}>${content.storageNote}</p>
    </div>`;
  }

  /**
   * Reports the chosen order, then draws again: the browser has moved the
   * select already, so a parent that keeps its old order sees it go back.
   */
  #chooseOrder(event: Event): void {
    const { value } = event.target as HTMLSelectElement;
    this.setAxisOrder?.(value as WktAxisOrder);
    this.requestUpdate();
  }

  /** Focus goes to the control the press set, as the button goes with the offer. */
  #rereadAs(order: WktAxisOrder): void {
    this.#orderSelect.value?.focus();
    this.reread?.(order);
  }
}

/** The outcome of an import, export or copy, in words with an icon. */
function feedbackTemplate(
  feedback: ShapesFeedback | null,
  testId: string,
): unknown {
  if (feedback === null) {
    return nothing;
  }
  const icon = feedback.kind === "error" ? WARNING_ICON : CHECK_CIRCLE_ICON;
  return html`<p class=${note} data-testid=${testId}>${drawIcon(icon, `${iconClass} ${noteIcon}`)}<span>${feedback.text}</span></p>`;
}

/** The words before a parent has handed over any: all empty. */
function emptyContent(): ShapesContent {
  return {
    title: "",
    empty: "",
    listLabel: "",
    deleteSelected: "",
    deleteAll: "",
    importHeading: "",
    axisOrderLabel: "",
    axisOrders: { "lng-lat": "", "lat-lng": "" },
    import: "",
    rereads: { "lng-lat": "", "lat-lng": "" },
    exportHeading: "",
    downloadGeoJson: "",
    downloadCsv: "",
    downloadWkt: "",
    copyLink: "",
    storageNote: "",
  };
}

let tag: string | undefined;

/** Defines the element once for this copy of the package, and names it. */
export function defineShapesSection(): string {
  tag ??= defineUnderFreeName("shapes", ShapesSectionElement);
  return tag;
}
