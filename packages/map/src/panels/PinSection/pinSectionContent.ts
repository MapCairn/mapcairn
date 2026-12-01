// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import {
  formatLatLng,
  type LatLng,
  type MessageCatalogue,
} from "@mapcairn/core";
import {
  type AddressState,
  type CopyStatus,
  type PinCardSnapshot,
  snapshotAt,
} from "../../tools/PinCard/pinCardSession";

/** What the pin card says, in the active language. */
export interface PinCardContent {
  /** The card's heading. */
  readonly heading: string;
  /** The label of the address lookup button. */
  readonly lookUp: string;
  /** The label the lookup button takes after a failure. */
  readonly tryAgain: string;
  /** Shown while the lookup runs. */
  readonly lookingUp: string;
  /** Shown after a failed lookup. */
  readonly lookupFailed: string;
  /** What the lookup sends and to whom: the host's words, or the catalogue's, which name no provider. */
  readonly lookupNote: string;
  /** Shown when there is no address at the pin. */
  readonly noAddress: string;
  /** The label of the copy button. */
  readonly copy: string;
  /** Shown after a copy. */
  readonly copied: string;
  /** Shown after a copy that failed. */
  readonly copyFailed: string;
  /** The label of the button that clears the pin. */
  readonly clear: string;
}

/** What the Pin section says, in the active language. */
export interface PinSectionContent {
  /** The section's heading. */
  readonly title: string;
  /** The label of the button that drops a pin at the centre of the map. */
  readonly drop: string;
  /** Shown beside the card while a pin is on the map. */
  readonly note: string;
  /** The words of the card. */
  readonly card: PinCardContent;
}

/**
 * Every word of the Pin section and its card, looked up by key in the
 * catalogue. A `lookupNote` from the host replaces the catalogue's, and an
 * empty one stays empty, so a host that has nothing to say there says nothing.
 */
export function pinSectionContent(
  { t }: MessageCatalogue,
  lookupNote?: string,
): PinSectionContent {
  return {
    title: t("panels.pin.title", {}),
    drop: t("panels.pin.drop", {}),
    note: t("panels.pin.note", {}),
    card: {
      heading: t("tools.pin.heading", {}),
      lookUp: t("tools.pin.lookUp", {}),
      tryAgain: t("tools.tryAgain", {}),
      lookingUp: t("tools.pin.lookingUp", {}),
      lookupFailed: t("tools.pin.lookupFailed", {}),
      lookupNote: lookupNote ?? t("tools.pin.lookupNote", {}),
      noAddress: t("tools.pin.noAddress", {}),
      copy: t("tools.pin.copy", {}),
      copied: t("tools.pin.copied", {}),
      copyFailed: t("tools.pin.copyFailed", {}),
      clear: t("tools.pin.clear", {}),
    },
  };
}

/** What the pin card shows for the pin on the map. */
export interface PinCardView {
  /** The coordinates as text, which are also what Copy writes. */
  readonly coordinates: string;
  /** Where the address lookup stands. */
  readonly address: AddressState;
  /** The result of the last copy. */
  readonly copy: CopyStatus;
  /** Whether the clipboard is a real one. A stand-in would answer and do nothing, so Copy is left out. */
  readonly canCopy: boolean;
  /** Whether the search provider is a real one. A stand-in would answer and do nothing, so the lookup is left out. */
  readonly canLookUp: boolean;
}

/** Which of the card's actions the ports behind them can do. */
export interface PinCardPorts {
  readonly canCopy: boolean;
  readonly canLookUp: boolean;
}

/**
 * What the card shows for a pin at `position`, from the session's snapshot.
 * Answers made for another position are left out, so a render that comes before
 * the session is reset never shows them.
 */
export function pinCardView(
  snapshot: PinCardSnapshot,
  position: LatLng,
  ports: PinCardPorts,
): PinCardView {
  const { address, copy } = snapshotAt(snapshot, position);
  return {
    coordinates: formatLatLng(position),
    address,
    copy,
    ...ports,
  };
}
