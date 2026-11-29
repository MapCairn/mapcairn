// SPDX-License-Identifier: AGPL-3.0-only
// Copyright MapCairn contributors

/** The start of a function's source text: `function`, an optional name and the opening bracket. */
const FUNCTION_HEAD = /^function\s*[\w$]*\s*\(/;

/**
 * The source text of a function for embedding in an inline script, under the
 * name it was written with. A bundler may rename a top-level function that
 * shares its name with another one (to `resolveTheme$1`) and a minifier
 * shortens it, so `Function.prototype.toString` alone would change the text,
 * and with it the content security policy hash of the script, from one build
 * to another.
 * @param fn - A function declared with the `function` keyword and referring to
 *   nothing outside itself.
 * @param name - The name to give it in the text.
 * @throws When `fn` is not a `function` declaration or expression, such as an
 *   arrow function, whose text has no name to replace.
 */
export function embeddedFunction(
  fn: (...args: never[]) => unknown,
  name: string,
): string {
  const source = fn.toString();
  if (!FUNCTION_HEAD.test(source)) {
    throw new Error(
      `Only a function declared with the function keyword can be embedded: ${source.slice(0, 40)}`,
    );
  }
  return source.replace(FUNCTION_HEAD, `function ${name}(`);
}
