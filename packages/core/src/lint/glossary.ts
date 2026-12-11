// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import type { SdkMessageKey } from "../messages/languagePack";

/**
 * One concept the interface names, the key that carries it and the term each
 * language uses for it, so one word stands for one idea throughout a language.
 */
export interface GlossaryConcept {
  /** The concept, in English. */
  readonly concept: string;
  /** A key whose English text names the concept, and whose value in every language holds its term. */
  readonly anchor: SdkMessageKey;
  /**
   * The agreed term, by language tag. A language with no entry is not checked
   * for this concept. The match ignores case.
   */
  readonly terms: Readonly<Record<string, string>>;
}

/**
 * The terms the language packs agree on. `languagePacks.test.ts` fails when
 * a pack's value for an anchor key does not contain its language's term, so a
 * drifting word is a failing test. A native reader confirms a language's row
 * before its pack is written.
 */
export const GLOSSARY: readonly GlossaryConcept[] = [
  {
    concept: "layer",
    anchor: "announce.layersUpdated",
    terms: { af: "Lae" },
  },
  {
    concept: "basemap",
    anchor: "panels.basemap.groupLabel",
    terms: { af: "Basiskaart" },
  },
  {
    concept: "settings",
    anchor: "app.sheetTitle.settings",
    terms: { af: "Instellings" },
  },
  {
    concept: "directions",
    anchor: "app.sheetTitle.directions",
    terms: { af: "Aanwysings" },
  },
  { concept: "shape", anchor: "panels.shapes.title", terms: { af: "Vorms" } },
  { concept: "pin", anchor: "panels.pin.title", terms: { af: "Speld" } },
  {
    concept: "import",
    anchor: "panels.shapes.importHeading",
    terms: { af: "Voer in" },
  },
  {
    concept: "export",
    anchor: "panels.shapes.exportHeading",
    terms: { af: "Voer uit" },
  },
  { concept: "map feature", anchor: "common.itemCount", terms: { af: "item" } },
  {
    concept: "map centre",
    anchor: "panels.pin.drop",
    terms: { af: "kaartmiddel" },
  },
  { concept: "offline", anchor: "announce.offline", terms: { af: "aflyn" } },
  { concept: "draw", anchor: "chrome.bar.draw", terms: { af: "Teken" } },
  {
    concept: "search",
    anchor: "panels.help.searchHeading",
    terms: { af: "Soek" },
  },
  {
    concept: "share",
    anchor: "tools.draw.nothingToShare",
    terms: { af: "deel" },
  },
  {
    concept: "language",
    anchor: "settings.language.label",
    terms: { af: "Taal" },
  },
];
