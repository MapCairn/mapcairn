// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors
import type { MessageCatalogue } from "@mapcairn/core";
import { memoLast } from "../../lit/memoLast";

/** The sheet's own words: the names of its two buttons. The title is the caller's. */
export interface SheetWords {
  /** The name of the handle that resizes the sheet. */
  readonly resize: string;
  /** The name of the button that closes it. */
  readonly close: string;
}

/** Looks up the sheet's words in the catalogue. */
export function sheetWords(messages: MessageCatalogue): SheetWords {
  return {
    resize: messages.t("chrome.sheet.resize", {}),
    close: messages.t("chrome.sheet.close", {}),
  };
}

/**
 * Makes the sheet's words for one sheet, kept for as long as the catalogue is
 * the same: a new object would draw the sheet again on every commit.
 */
export function createSheetWords(): (messages: MessageCatalogue) => SheetWords {
  const memo = memoLast<SheetWords>();
  return (messages) => memo([messages], () => sheetWords(messages));
}
