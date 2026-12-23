// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
/**
 * Why a copy failed: the person or the browser refused (`denied`), the
 * browser cannot copy (`unsupported`), or it tried and failed (`failed`). A
 * later release may add a kind, so read it with a default branch.
 */
export type ClipboardFailureKind = "denied" | "unsupported" | "failed";

/** The result of a copy. */
export type ClipboardResult =
  | { readonly ok: true }
  | { readonly ok: false; readonly kind: ClipboardFailureKind };

/** Copies text. Never throws. */
export interface ClipboardWriter {
  /** Copies text to the clipboard. It resolves to a result and never rejects; a failure carries its kind. */
  writeText(text: string): Promise<ClipboardResult>;
}
