// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import type { CreditsElement } from "../chrome/Attribution/CreditsElement";
import type { EndStackElement } from "../chrome/EndStack/EndStackElement";
import type { ReadoutElement } from "../chrome/MapReadout/ReadoutElement";
import type { SheetElement } from "../chrome/Sheet/SheetElement";
import type { OverlaysElement } from "../host/overlays/OverlaysElement";
import type { MapKeyElement } from "../layers/MapKeyElement";
import type { DrawToolbarElement } from "../tools/DrawToolbar/DrawToolbarElement";
import type { MeasureToolbarElement } from "../tools/MeasureToolbar/MeasureToolbarElement";
import type { SearchPillElement } from "../tools/SearchPill/SearchPillElement";
import type { TourCardElement } from "../tools/Tour/TourCardElement";
import type { StatusMessageElement } from "../ui/StatusMessage/StatusMessageElement";
import type { PrivateElementTags } from "./privateElements";

/**
 * The class of each private element that is drawn as a {@link LeafPart}, by
 * the key its name has in `PrivateElementTags`. Type only: nothing here loads
 * Lit.
 */
export interface LeafElements {
  readonly credits: CreditsElement;
  readonly draw: DrawToolbarElement;
  readonly endStack: EndStackElement;
  readonly mapKey: MapKeyElement;
  readonly measure: MeasureToolbarElement;
  readonly overlays: OverlaysElement;
  readonly readout: ReadoutElement;
  readonly search: SearchPillElement;
  readonly sheet: SheetElement;
  readonly status: StatusMessageElement;
  readonly tour: TourCardElement;
}

/** The keys of the private elements that have a {@link LeafPart}. */
export type LeafKey = keyof LeafElements & keyof PrivateElementTags;

/**
 * A part that is one private element and nothing else: which element it is,
 * the class on its box and how its properties are set from the part's props.
 * It is plain data and a function, with no React and no DOM of its own, so
 * the React component `Leaf` draws it today and an owner that is not React
 * will be able to: make the element named `element` in `PrivateElementTags`,
 * give it `className`, call `configure`, then `flush` it. `configure` takes
 * the class of the element the key names, so a part cannot set another
 * element's properties.
 */
export interface LeafPart<Key extends LeafKey, Props> {
  /** Which private element draws the part, as a key of the names it was defined under. */
  readonly element: Key;
  /** Applied to the element, which is the part's own outer box. */
  readonly className?: string;
  /** Hands the element what it draws. Safe to call again with new props. */
  readonly configure: (element: LeafElements[Key], props: Props) => void;
}
