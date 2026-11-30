// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import type { FeatureFileFormat } from "@mapcairn/core";
import {
  html,
  nothing,
  type PropertyDeclarations,
  type PropertyValues,
} from "lit";
import { DOWNLOAD_SIMPLE_ICON, FILE_XLS_ICON } from "../lit/icons.generated";
import { defineUnderFreeName, PrivateElement } from "../lit/PrivateElement";
import { buttonTemplate } from "../ui/Button/buttonTemplate";
import { visuallyHidden } from "../ui/VisuallyHidden/VisuallyHidden.css";
import { muted, saveActions, saveFeatures, saveOutcome } from "./Layers.css";
import type { SaveFeaturesContent } from "./saveFeaturesContent";

/**
 * The buttons that save a layer's features, drawn as a private element: a
 * group named for the layer, what is saved, the outcome of the last save and
 * a button for each file type. It holds no copy and builds no file: every
 * word of `content` is looked up by its parent, which owns the features, the
 * file saver and the announcement, and is told which button was pressed by
 * the `save` callback. When an outcome arrives it brings the group into view,
 * because the sheet may be half open with the buttons at its edge and a
 * person who cannot hear the announcement would otherwise not see it.
 */
export class SaveFeaturesElement extends PrivateElement {
  static override properties: PropertyDeclarations = {
    layerId: { attribute: false },
    content: { attribute: false },
    outcome: { attribute: false },
  };

  /** The layer's id, which the test ids are made from. */
  declare layerId: string;
  /** The group's words. */
  declare content: SaveFeaturesContent;
  /** What happened to the last save, written beside the buttons; null before there has been one. */
  declare outcome: string | null;
  /** Called with the file type of the button a person pressed; a press with none set does nothing. */
  save: ((type: FeatureFileFormat) => void) | undefined = undefined;

  constructor() {
    super();
    this.layerId = "";
    this.content = { group: "", note: "", geojson: "", csv: "" };
    this.outcome = null;
  }

  protected override updated(changed: PropertyValues<this>): void {
    if (changed.has("outcome") && this.outcome !== null) {
      this.querySelector("fieldset")?.scrollIntoView?.({ block: "nearest" });
    }
  }

  protected override render(): unknown {
    return html`<fieldset
      class=${saveFeatures}
      data-testid=${`layer-save-${this.layerId}`}
    >
      <legend class=${visuallyHidden}>${this.content.group}</legend>
      <p class=${muted}>${this.content.note}</p>
      ${
        this.outcome === null
          ? nothing
          : html`<p
              class="${muted} ${saveOutcome}"
              data-testid=${`layer-save-status-${this.layerId}`}
            >${this.outcome}</p>`
      }
      <div class=${saveActions}>
        ${buttonTemplate({
          variant: "secondary",
          label: this.content.geojson,
          icon: DOWNLOAD_SIMPLE_ICON,
          testId: `layer-save-geojson-${this.layerId}`,
          onClick: () => this.save?.("geojson"),
        })}
        ${buttonTemplate({
          variant: "secondary",
          label: this.content.csv,
          icon: FILE_XLS_ICON,
          testId: `layer-save-csv-${this.layerId}`,
          onClick: () => this.save?.("csv"),
        })}
      </div>
    </fieldset>`;
  }
}

let tag: string | undefined;

/** Defines the element once for this copy of the package, and names it. */
export function defineSaveFeatures(): string {
  tag ??= defineUnderFreeName("save-features", SaveFeaturesElement);
  return tag;
}
