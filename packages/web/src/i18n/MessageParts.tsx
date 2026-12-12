/** @jsxImportSource hono/jsx */
// SPDX-License-Identifier: Apache-2.0
// Copyright MapCairn contributors
import type { Child } from "hono/jsx";
import { type HostMessageKey, hostMessage } from "./hostMessages";

/** Matches a `{name}` placeholder in a message, keeping the name. */
const PLACEHOLDER = /\{(\w+)\}/g;

/** The name of a placeholder found while splitting a message. */
export interface PlaceholderPiece {
  readonly placeholder: string;
}

/**
 * Splits a message around its `{name}` placeholders into the text
 * between them and the placeholders themselves, in order. Text that is empty
 * is left out.
 */
export function splitAroundPlaceholders(
  text: string,
): ReadonlyArray<string | PlaceholderPiece> {
  const pieces: Array<string | PlaceholderPiece> = [];
  let from = 0;
  for (const match of text.matchAll(PLACEHOLDER)) {
    if (match.index > from) {
      pieces.push(text.slice(from, match.index));
    }
    pieces.push({ placeholder: match[1] ?? "" });
    from = match.index + match[0].length;
  }
  if (from < text.length) {
    pieces.push(text.slice(from));
  }
  return pieces;
}

/** Props of {@link MessageParts}. */
export interface MessagePartsProps {
  /** The key of the text in the host's own messages, whose placeholders name the `parts`. */
  readonly messageKey: HostMessageKey;
  /** What to put in place of each `{name}` placeholder: a link, a `<code>` span. */
  readonly parts: Readonly<Record<string, Child>>;
}

/**
 * Renders a host message whose placeholders stand for elements rather
 * than text, such as a link or a `<code>` span, so the surrounding words stay
 * one sentence and the markup stays in the component. The
 * message holds only `{name}` placeholders, never markup. A
 * placeholder with no entry in `parts` stays as written.
 *
 * @remarks The message is read with its placeholders untouched, and this
 *   component splits it around them.
 */
export function MessageParts({ messageKey, parts }: MessagePartsProps) {
  const pieces = splitAroundPlaceholders(hostMessage(messageKey));
  return (
    <>
      {pieces.map((piece) =>
        typeof piece === "string"
          ? piece
          : (parts[piece.placeholder] ?? `{${piece.placeholder}}`),
      )}
    </>
  );
}
