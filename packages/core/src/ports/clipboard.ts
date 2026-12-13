// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
/** The result of a copy. */
export type ClipboardResult =
  | { readonly ok: true }
  | {
      readonly ok: false;
      readonly kind: "denied" | "unsupported" | "failed";
    };

/** Copies text. Never throws. */
export interface ClipboardPort {
  /** Copies text to the clipboard. It resolves to a result and never rejects; a failure carries its kind. */
  writeText(text: string): Promise<ClipboardResult>;
}
