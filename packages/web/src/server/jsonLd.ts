// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors

/** The characters that could end or confuse a script element, as their JSON escapes. */
const UNSAFE_IN_SCRIPT: Readonly<Record<string, string>> = {
  "<": "\\u003c",
  ">": "\\u003e",
  "&": "\\u0026",
  "\u2028": "\\u2028",
  "\u2029": "\\u2029",
};

/**
 * The text of a `<script type="application/ld+json">` for `value`: its JSON
 * with `<`, `>`, `&` and the line and paragraph separators written as `\u`
 * escapes. A reader of JSON gets the same value back, and no string in the
 * data, such as `</script>`, can end the element or open another.
 * @remarks This is raw output, written without further escaping, so it is one
 *   of the few sources `dangerouslySetInnerHTML` may carry.
 */
export function jsonLdText(value: unknown): string {
  return JSON.stringify(value).replace(
    /[<>&\u2028\u2029]/g,
    (character) => UNSAFE_IN_SCRIPT[character] ?? character,
  );
}
