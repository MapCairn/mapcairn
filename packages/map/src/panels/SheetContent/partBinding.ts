// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import type { MessageCatalogue } from "@mapcairn/core";
import type { Announce } from "../../ui/LiveRegion/announcer";

/** What every part of the sheet's content reads besides its own inputs. */
export interface PartContext {
  /** The id of the part's heading, from the content's prefix, which also starts the ids inside it. */
  readonly headingId: string;
  /** The active catalogue. */
  readonly messages: MessageCatalogue;
  /** Says what happened, through the page's one live region. */
  readonly announce: Announce;
}

/**
 * What hands one part's element its content and callbacks, and keeps what is
 * the part's own between draws. One is made for each element and kept while the
 * part is drawn.
 */
export interface PartBinding<Element, Inputs> {
  /** Hands the element what it draws. Equal inputs hand it the same objects, so it does not draw again. */
  readonly draw: (
    element: Element,
    inputs: Inputs,
    context: PartContext,
  ) => void;
  /** Drops work still under way, when the part leaves the page. */
  readonly dispose?: () => void;
}
