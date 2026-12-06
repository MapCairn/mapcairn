// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import type { MapProjection, ReadingDirection } from "@mapcairn/core";
import { html, nothing, type PropertyDeclarations } from "lit";
import { live } from "lit/directives/live.js";
import { ref } from "lit/directives/ref.js";
import { drawIcon } from "../../lit/drawIcon";
import { CHECK_ICON } from "../../lit/icons.generated";
import { defineUnderFreeName, PrivateElement } from "../../lit/PrivateElement";
import { buttonTemplate } from "../../ui/Button/buttonTemplate";
import { icon } from "../../ui/Icon/Icon.css";
import { group } from "../../ui/SegmentedControl/SegmentedControl.css";
import {
  defineSegmentedControl,
  type SegmentedControlElement,
} from "../../ui/SegmentedControl/SegmentedControlElement";
import { visuallyHidden } from "../../ui/VisuallyHidden/VisuallyHidden.css";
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

/** Intrinsic size of a basemap preview, in CSS pixels. Reserves the space before load. */
const THUMB_WIDTH = 160;
const THUMB_HEIGHT = 120;

/**
 * The basemap picker, drawn as a private element: a radio group of tiles, each
 * a native radio inside a label, and, while any basemap is marked unavailable,
 * a "Try again" button under the group, then the Map shape field (flat or
 * globe) that belongs to the same Map style section. It holds no copy and
 * knows no catalogue: `content` says what every tile and the shape field show,
 * in the active language, and the parent is told what a person did by the
 * `choose`, `keep`, `retry` and `setProjection` callbacks.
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
    projection: { attribute: false },
    direction: { attribute: false },
    failedPreviews: { state: true },
  };

  /** What the picker shows. */
  declare content: BasemapPickerContent;
  /** The `name` shared by the radios, which makes them one native group. Unique on the page. */
  declare groupName: string;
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
      groupLabel: "",
      unavailableNote: "",
      tryAgain: "",
      offerRetry: false,
      tiles: [],
      shape: { label: "", options: [] },
    };
    this.groupName = "";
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
  // instead of being lost with it.
  private tryAgain(): void {
    this.retry?.();
    this.querySelector<HTMLInputElement>("input:checked")?.focus();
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
    return html`<div
        role="radiogroup"
        aria-label=${this.content.groupLabel}
        class=${grid}
        data-testid="basemap-picker"
      >
        ${this.content.tiles.map((item) => this.tileTemplate(item))}
      </div>
      ${
        this.content.offerRetry
          ? html`<div class=${retry}>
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
      </div>`;
  }
}

let tag: string | undefined;

/** Defines the element once for this copy of the package, and names it. */
export function defineBasemapPicker(): string {
  tag ??= defineUnderFreeName("basemap", BasemapPickerElement);
  return tag;
}
