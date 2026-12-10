// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import {
  createMessageCatalogue,
  EN_GB_CATALOGUE,
  type MessageCatalogue,
} from "@mapcairn/core";
import { AFRIKAANS } from "@mapcairn/core/languages/af";
import { describe, expect, it } from "vitest";
import { areaOptions } from "./tools/Directions/directionsContent";
import { drawToolbarContent } from "./tools/DrawToolbar/drawToolbarContent";

/** Whether `name` holds `label` as whole words, ignoring case, as a voice-control user says it (WCAG 2.5.3). */
function nameHoldsLabel(name: string, label: string): boolean {
  const escaped = label.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(
    `(?<![\\p{L}\\p{N}])${escaped}(?![\\p{L}\\p{N}])`,
    "iu",
  ).test(name);
}

const LANGUAGES: readonly [string, MessageCatalogue][] = [
  ["en-GB", createMessageCatalogue("en-GB", EN_GB_CATALOGUE, EN_GB_CATALOGUE)],
  [
    "af",
    createMessageCatalogue("af", AFRIKAANS.messages, EN_GB_CATALOGUE, {
      fallbackLanguage: "en-GB",
    }),
  ],
];

describe.each(LANGUAGES)("label in name (%s)", (_tag, messages) => {
  it("names each draw button with the words it shows", () => {
    const content = drawToolbarContent(messages, "Drawing");
    const pairs: readonly (readonly [string, string])[] = [
      [content.insertPointLabel, content.insertPoint],
      [content.removePointLabel, content.removePoint],
      [content.smallerRadiusLabel, content.smallerRadius],
      [content.largerRadiusLabel, content.largerRadius],
      [content.radiusToCentreLabel, content.radiusToCentre],
      [content.addPointLabel, content.addPoint],
      [content.movePointLabel, content.movePoint],
      [content.shapesLabel, content.shapesAndExport],
    ];
    for (const [label, name] of pairs) {
      expect(nameHoldsLabel(name, label), `"${name}" lacks "${label}"`).toBe(
        true,
      );
    }
  });

  it("names each travel-time button with the time it shows", () => {
    for (const { label, description } of areaOptions(messages)) {
      expect(
        nameHoldsLabel(description, label),
        `"${description}" lacks "${label}"`,
      ).toBe(true);
    }
  });
});
