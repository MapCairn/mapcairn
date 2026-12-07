// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import type { MapProjection, ReadingDirection } from "@mapcairn/core";
import { html, nothing, type PropertyDeclarations } from "lit";
import { live } from "lit/directives/live.js";
import { ref } from "lit/directives/ref.js";
import { drawIcon } from "../../lit/drawIcon";
import { CARET_DOWN_ICON, CHECK_ICON } from "../../lit/icons.generated";
import { defineUnderFreeName, PrivateElement } from "../../lit/PrivateElement";
import { buttonTemplate } from "../../ui/Button/buttonTemplate";
import { icon } from "../../ui/Icon/Icon.css";
import { group } from "../../ui/SegmentedControl/SegmentedControl.css";
import {
  defineSegmentedControl,
  type SegmentedControlElement,
} from "../../ui/SegmentedControl/SegmentedControlElement";
import { visuallyHidden } from "../../ui/VisuallyHidden/VisuallyHidden.css";
import { section as sectionBlock } from "../Section/Section.css";
import {
  badge,
  badgeIcon,
  dataNote,
  grid,
  image,
  name,
  retry,
  shapeField,
  shapeLabel,
  swatch,
  swatchColourVar,
  thumb,
  tile,
} from "./BasemapPicker.css";
import type {
  BasemapPickerContent,
  BasemapTileContent,
} from "./basemapPickerContent";
import * as mapStyle from "./MapStyleRow.css";

/** Intrinsic size of a basemap preview, in CSS pixels. Reserves the space before load. */
const THUMB_WIDTH = 160;
const THUMB_HEIGHT = 120;

/**
 * The Map style section, drawn as a private element, in three lines. The first
 * is a disclosure row, collapsed by default, whose summary names the basemap
 * shown and whose body is a radio group of tiles, each a native radio inside a
 * label. Under it, while any basemap is marked unavailable, a note and a "Try
 * again" button, outside the disclosure so a closed row never hides them. Then
 * the Map shape field (flat or globe), also outside it, always in view. The
 * element holds no copy and knows no catalogue: `content` says what every
 * line shows, in the active language, and the parent is told what a person did
 * by the `choose`, `keep`, `retry` and `setProjection` callbacks.
 *
 * @remarks Native radios give one tab stop for the group and arrow keys that
 *   move and select in one step. The radio is drawn with `live()` and the
 *   element draws again after reporting, so a parent that does not follow a
 *   choice sees the group go back to the basemap it shows.
 */
export class BasemapPickerElement extends PrivateElement {
  static override properties: PropertyDeclarations = {
    content: { attribute: false },
    groupName: { attribute: false },
    headingId: { attribute: false },
    open: { attribute: false },
    projection: { attribute: false },
    direction: { attribute: false },
    failedPreviews: { state: true },
  };

  /** What the picker shows. */
  declare content: BasemapPickerContent;
  /** The `name` shared by the radios, which makes them one native group. Unique on the page. */
  declare groupName: string;
  /** The id of the row's summary, which the sheet moves focus to. Unique on the page. */
  declare headingId: string;
  /**
   * Whether the Map style row is open. It starts closed; a person's press, or
   * the sheet being asked for the basemap section, changes it, and a draw with
   * new content leaves it as it is. It is bound as an attribute, never forced
   * on the element with `live()`: the browser reports a toggle after the row
   * has opened, and a draw in between must not shut it.
   */
  declare open: boolean;
  /** The chosen map shape. */
  declare projection: MapProjection;
  /** The page's reading direction, which the Map shape arrow keys follow. */
  declare direction: ReadingDirection;
  /** The preview addresses that failed to load, whose tiles draw their swatch instead. */
  declare failedPreviews: ReadonlySet<string>;
  /** Called with the id of another tile that is chosen. A press with none set does nothing. */
  choose: ((id: string) => void) | undefined = undefined;
  /**
   * Called with the id of the tile that is already shown when it is pressed:
   * it gives no change, but a host whose default follows the theme takes it as
   * the person choosing it.
   */
  keep: ((id: string) => void) | undefined = undefined;
  /** Called when a person presses "Try again", before focus moves to the chosen radio. */
  retry: (() => void) | undefined = undefined;
  /** Called with the map shape a person picked. */
  setProjection: ((projection: MapProjection) => void) | undefined = undefined;

  readonly #shape = this.#shapeControl();

  constructor() {
    super();
    this.content = {
      title: "",
      summary: "",
      groupLabel: "",
      unavailableNote: "",
      tryAgain: "",
      offerRetry: false,
      tiles: [],
      shape: { label: "", options: [] },
    };
    this.groupName = "";
    this.headingId = "";
    this.open = false;
    this.projection = "flat";
    this.direction = "ltr";
    this.failedPreviews = new Set();
  }

  /** Resolves when this and the Map shape control have drawn. */
  protected override async getUpdateComplete(): Promise<boolean> {
    const done = await super.getUpdateComplete();
    if (this.#shape.isConnected) {
      await this.#shape.updateComplete;
    }
    return done;
  }

  protected override willUpdate(): void {
    const { label, options } = this.content.shape;
    this.#shape.label = label;
    this.#shape.options = options;
    this.#shape.value = this.projection;
    this.#shape.direction = this.direction;
  }

  /** The segmented control of this copy of the package that draws Map shape. */
  #shapeControl(): SegmentedControlElement {
    const control = document.createElement(
      defineSegmentedControl(),
    ) as SegmentedControlElement;
    control.className = group;
    control.setAttribute("data-testid", "projection-option");
    control.itemTestId = "projection-option";
    control.choose = (value) => this.setProjection?.(value as MapProjection);
    return control;
  }

  private choosing(id: string): void {
    this.choose?.(id);
    this.requestUpdate();
  }

  // The tile already shown gives no change event, so its press is reported
  // here, without an announcement: nothing about the map changed.
  private pressed(item: BasemapTileContent): void {
    if (item.selected) {
      this.keep?.(item.id);
    }
  }

  // Clearing the marks removes the button, so focus moves to the chosen radio
  // instead of being lost with it, or to the summary while the row is closed
  // and the radio cannot take it.
  private tryAgain(): void {
    this.retry?.();
    const target = this.open
      ? this.querySelector<HTMLInputElement>("input:checked")
      : this.querySelector<HTMLElement>("summary");
    target?.focus();
  }

  private toggled(event: Event): void {
    this.open = (event.target as HTMLDetailsElement).open;
  }

  private failPreview(address: string): void {
    this.failedPreviews = new Set(this.failedPreviews).add(address);
  }

  private tileTemplate(item: BasemapTileContent) {
    const loadable =
      item.preview !== undefined && !this.failedPreviews.has(item.preview)
        ? item.preview
        : undefined;
    // The colour goes on through CSSOM, never as an inline `style`, which the
    // production CSP refuses.
    const paint = (element?: Element) => {
      (element as HTMLElement | undefined)?.style.setProperty(
        swatchColourVar,
        item.swatch,
      );
    };
    return html`<label class=${tile} data-testid=${`basemap-option-${item.id}`}>
      <input
        type="radio"
        class=${visuallyHidden}
        name=${this.groupName}
        value=${item.id}
        .checked=${live(item.selected)}
        ?disabled=${item.unavailable && !item.selected}
        @change=${() => this.choosing(item.id)}
        @click=${() => this.pressed(item)}
      />
      <span class=${thumb({ selected: item.selected, unavailable: item.unavailable })}>
        ${
          loadable === undefined
            ? html`<span
                class=${swatch}
                ${ref(paint)}
                data-testid=${`basemap-swatch-${item.id}`}
              ></span>`
            : html`<img
                class=${image}
                src=${loadable}
                alt=""
                width=${THUMB_WIDTH}
                height=${THUMB_HEIGHT}
                loading="lazy"
                decoding="async"
                @error=${() => this.failPreview(loadable)}
              />`
        }
        ${
          item.selected
            ? html`<span class=${badge} data-testid=${`basemap-selected-${item.id}`}
                >${drawIcon(CHECK_ICON, `${icon} ${badgeIcon}`)}</span
              >`
            : nothing
        }
      </span>
      <span class=${name({ selected: item.selected })}>${item.name}</span>
      ${
        item.unavailable
          ? html`<span
              class=${dataNote}
              data-testid=${`basemap-unavailable-note-${item.id}`}
              >${this.content.unavailableNote}</span
            >`
          : nothing
      }
    </label>`;
  }

  protected override render(): unknown {
    return html`<div class=${sectionBlock} data-testid="sheet-section-basemap">
      <details
        class=${mapStyle.row}
        ?open=${this.open}
        @toggle=${(event: Event) => this.toggled(event)}
      >
        <summary id=${this.headingId} class=${mapStyle.summary} data-testid="map-style-toggle"
          ><span class=${mapStyle.words}><span class=${mapStyle.label} data-testid="map-style-label">${this.content.title}</span> <span class=${mapStyle.value} data-testid="map-style-value">${this.content.summary}</span></span>${drawIcon(CARET_DOWN_ICON, `${icon} ${mapStyle.caret}`)}</summary
        >
        <div
          role="radiogroup"
          aria-label=${this.content.groupLabel}
          class=${grid}
          data-testid="basemap-picker"
        >
          ${this.content.tiles.map((item) => this.tileTemplate(item))}
        </div>
      </details>
      ${
        this.content.offerRetry
          ? html`<div class=${retry}>
              <p class=${dataNote}>${this.content.unavailableNote}</p>
              ${buttonTemplate({
                variant: "quiet",
                label: this.content.tryAgain,
                testId: "basemap-try-again",
                onClick: () => this.tryAgain(),
              })}
            </div>`
          : nothing
      }
      <div class=${shapeField}>
        <p class=${shapeLabel} aria-hidden="true">${this.content.shape.label}</p>${this.#shape}
      </div>
    </div>`;
  }
}

let tag: string | undefined;

/** Defines the element once for this copy of the package, and names it. */
export function defineBasemapPicker(): string {
  tag ??= defineUnderFreeName("basemap", BasemapPickerElement);
  return tag;
}
