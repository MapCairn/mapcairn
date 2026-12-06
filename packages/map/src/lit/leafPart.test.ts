// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import { beforeAll, describe, expect, it } from "vitest";
import { CreditsElement } from "../chrome/Attribution/CreditsElement";
import { EndStackElement } from "../chrome/EndStack/EndStackElement";
import { MapChromeElement } from "../chrome/MapChrome/MapChromeElement";
import { ReadoutElement } from "../chrome/MapReadout/ReadoutElement";
import { SheetElement } from "../chrome/Sheet/SheetElement";
import { ToolBarElement } from "../chrome/ToolBar/ToolBarElement";
import { OverlaysElement } from "../host/overlays/OverlaysElement";
import { MapKeyElement } from "../layers/MapKeyElement";
import { DrawToolbarElement } from "../tools/DrawToolbar/DrawToolbarElement";
import { MeasureToolbarElement } from "../tools/MeasureToolbar/MeasureToolbarElement";
import { SearchPillElement } from "../tools/SearchPill/SearchPillElement";
import { TourCardElement } from "../tools/Tour/TourCardElement";
import { SegmentedControlElement } from "../ui/SegmentedControl/SegmentedControlElement";
import { SliderElement } from "../ui/Slider/SliderElement";
import { StatusMessageElement } from "../ui/StatusMessage/StatusMessageElement";
import { SwitchElement } from "../ui/Switch/SwitchElement";
import { definePrivateElements } from "./elements";
import type { LeafElements, LeafKey } from "./leafPart";
import type { PrivateElementTags } from "./privateElements";

/**
 * The class each leaf key names. Typed against `LeafElements`, so a class that
 * is not the one the table gives a key does not compile.
 */
const classes: { readonly [Key in LeafKey]: new () => LeafElements[Key] } = {
  chrome: MapChromeElement,
  credits: CreditsElement,
  draw: DrawToolbarElement,
  endStack: EndStackElement,
  mapKey: MapKeyElement,
  measure: MeasureToolbarElement,
  overlays: OverlaysElement,
  readout: ReadoutElement,
  search: SearchPillElement,
  segmented: SegmentedControlElement,
  sheet: SheetElement,
  slider: SliderElement,
  status: StatusMessageElement,
  switch: SwitchElement,
  toolBar: ToolBarElement,
  tour: TourCardElement,
};

let tags: PrivateElementTags;

beforeAll(() => {
  tags = definePrivateElements();
});

describe("LeafElements", () => {
  it("gives every key the class its tag was defined with", () => {
    for (const key of Object.keys(classes) as LeafKey[]) {
      expect(customElements.get(tags[key]), key).toBe(classes[key]);
    }
  });
});
