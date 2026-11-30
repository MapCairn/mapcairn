// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import type { MessageCatalogue } from "@mapcairn/core";

/** What the Save image section says, in the active language. */
export interface ExportContent {
  /** The section's heading. */
  readonly title: string;
  /** What the button saves and where the image is drawn. */
  readonly description: string;
  /** The button's label. */
  readonly save: string;
  /** Shown while the last attempt to save has failed. */
  readonly error: string;
}

/** Every word of the Save image section, looked up by key in the catalogue. */
export function exportContent({ t }: MessageCatalogue): ExportContent {
  return {
    title: t("panels.export.title", {}),
    description: t("panels.export.description", {}),
    save: t("panels.export.save", {}),
    error: t("panels.export.error", {}),
  };
}
